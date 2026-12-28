#!/usr/bin/env python3
"""Trang xác nhận nhãn cho bộ thử (state/bo_thu) — chạy CỤC BỘ trên máy này.

Ảnh khuôn mặt là dữ liệu sinh trắc học: trang không đưa ảnh lên dịch vụ nào bên
ngoài, và chỉ mở được khi có mã truy cập ngẫu nhiên in ra lúc khởi động.

  python scripts/kpi/gan-nhan.py [--cong 8095]          chỉ mở được trên máy này
  python scripts/kpi/gan-nhan.py --mang                 cho máy khác cùng mạng LAN vào
  → mở đường dẫn có ?t=<mã> mà script in ra

Mặc định CHỈ nghe trên 127.0.0.1. Mở ra mạng LAN (--mang) là đưa ảnh khuôn mặt
ra mạng nội bộ — chỉ làm khi người phụ trách đồng ý, và tắt ngay khi gán xong.

Mỗi ảnh có nhãn ĐỀ XUẤT (kết luận hiện tại của hệ thống). Người gán bấm "Đúng",
hoặc chọn người khác / "Người lạ" / "Bỏ" (không phải mặt, không nhận ra được).
Nhãn ghi ngay vào state/bo_thu/nhan.json kèm tên người gán và thời điểm; mọi lần
sửa được giữ trong "lich_su" để kiểm tra chéo.
"""
import argparse
import json
import os
import secrets
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

KHOA = threading.Lock()
MA = os.environ.get("GAN_NHAN_TOKEN") or secrets.token_urlsafe(12)


def du_lieu():
    m = B.doc_json(B.MANIFEST)
    kho = B.doc_json(B.KHO_JSON) or []
    mau = {}
    for it in kho:
        mau.setdefault(it["label"], [])
        if len(mau[it["label"]]) < 3:
            mau[it["label"]].append(it["file"])
    nhan = (B.doc_json(B.NHAN, {}) or {}).get("nhan", {})
    # Gợi ý từ scripts/kpi/goi-y-nhan.py (28/12/2026): nguồn đối chiếu thứ hai để
    # đánh dấu ảnh "cần xem". Không có tệp thì trang chạy như cũ.
    goi_y = (B.doc_json(os.path.join(B.THU_MUC, "goi-y.json"), {}) or {}).get("goi_y", {})
    return {"anh": m["anh"], "nhan": nhan, "nguoi": sorted(mau), "mau": mau, "goi_y": goi_y,
            "NGUOI_LA": B.NGUOI_LA, "BO_QUA": B.BO_QUA}


def ghi_nhan(id_, label, nguoi):
    with KHOA:
        d = B.doc_json(B.NHAN, {}) or {}
        d.setdefault("nhan", {})
        d.setdefault("lich_su", [])
        luc = time.strftime("%Y-%m-%dT%H:%M:%S")
        cu = d["nhan"].get(id_)
        d["nhan"][id_] = {"label": label, "nguoi": nguoi, "luc": luc}
        d["lich_su"].append({"id": id_, "label": label, "nguoi": nguoi, "luc": luc,
                             "truoc": cu["label"] if cu else None})
        B.ghi_json(B.NHAN, d)
        return len(d["nhan"])


def ghi_nhieu(ds, nguoi):
    """Xác nhận nhiều ảnh một lần (nút "Xác nhận tất cả"). Mỗi ảnh vẫn có dòng
    lịch sử riêng, ghi rõ là xác nhận hàng loạt."""
    with KHOA:
        d = B.doc_json(B.NHAN, {}) or {}
        d.setdefault("nhan", {})
        d.setdefault("lich_su", [])
        luc = time.strftime("%Y-%m-%dT%H:%M:%S")
        for id_, label in ds:
            cu = d["nhan"].get(id_)
            d["nhan"][id_] = {"label": label, "nguoi": nguoi, "luc": luc, "hang_loat": True}
            d["lich_su"].append({"id": id_, "label": label, "nguoi": nguoi, "luc": luc,
                                 "truoc": cu["label"] if cu else None, "hang_loat": True})
        B.ghi_json(B.NHAN, d)
        return len(d["nhan"])


TRANG = r"""<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Gán nhãn bộ thử</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#1d2330;--mute:#677086;--ok:#1f8a4c;--la:#9a5b00;--bo:#8a2b2b;--line:#dfe3ea;--acc:#3b5bdb}
@media (prefers-color-scheme:dark){:root{--bg:#14171d;--card:#1d2129;--ink:#e6e9ef;--mute:#9aa3b5;--line:#2c3240;--acc:#7c94ff}}
*{box-sizing:border-box}body{margin:0;font:14px/1.4 system-ui,sans-serif;background:var(--bg);color:var(--ink)}
header{position:sticky;top:0;z-index:2;background:var(--card);border-bottom:1px solid var(--line);padding:10px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
header b{font-size:15px}input,select,button{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
button{cursor:pointer}button.ok{background:var(--ok);border-color:var(--ok);color:#fff}
.bar{flex:1;min-width:120px;height:8px;background:var(--line);border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:var(--ok)}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;padding:16px}
.c{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px}
.c.xong{opacity:.55}.anh{display:flex;gap:8px;align-items:flex-start}
.anh img.t{width:140px;height:140px;object-fit:cover;border-radius:8px;background:var(--line)}
.mau{display:flex;flex-direction:column;gap:4px}.mau img{width:64px;height:64px;object-fit:cover;border-radius:6px}
.mau small{color:var(--mute);max-width:90px}.meta{color:var(--mute);font-size:12px}
.tag{font-weight:600}.tag.la{color:var(--la)}.tag.bo{color:var(--bo)}.tag.ok{color:var(--ok)}
.row{display:flex;gap:6px;flex-wrap:wrap}.row select{flex:1;min-width:0}
.huong-dan{margin:12px 16px 0;color:var(--mute);max-width:80ch}.c.nghi{border-color:var(--la);box-shadow:inset 3px 0 0 var(--la)}
.ly{display:flex;flex-wrap:wrap;gap:4px}.ly span{font-size:11px;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--la) 14%,transparent);color:var(--la)}
.ung{font-size:12px;color:var(--mute)}
</style></head><body>
<header><b>Gán nhãn bộ thử</b>
<label>Người gán <input id="ng" placeholder="Tên của bạn" size="12"></label>
<select id="loc"><option value="xem">Cần xem kỹ</option><option value="chua">Chưa xác nhận</option><option value="tat">Tất cả</option><option value="la">Đề xuất: người lạ</option><option value="quen">Đề xuất: người quen</option></select>
<span id="dem"></span><div class="bar"><i id="tien"></i></div>
<button class="ok" id="tatca" onclick="xacNhanHet()">Xác nhận tất cả còn lại</button></header>
<p class="huong-dan">Mỗi ảnh đã có <b>nhãn gán sẵn</b> (kết luận của hệ thống). Ảnh <span class="tag la">cần xem kỹ</span> là ảnh mà đối chiếu ảnh mẫu cho kết quả khác, điểm sát ngưỡng, hoặc không dò được mặt — xem những ảnh này trước, sửa ảnh sai bằng ô "Chọn khác…" hoặc nút gợi ý. Xem xong thì bấm <b>Xác nhận tất cả còn lại</b>.</p>
<main id="ds"></main>
<script>
const T=new URLSearchParams(location.search).get('t');let D;
const ten=v=>v===D.NGUOI_LA?'Người lạ (không có trong kho)':v===D.BO_QUA?'Bỏ (không phải mặt / không rõ)':v;
const cls=v=>v===D.NGUOI_LA?'la':v===D.BO_QUA?'bo':'ok';
const img=f=>`/img/${f}?t=${T}`;
const ng=document.getElementById('ng');try{ng.value=localStorage.getItem('ng')||''}catch(e){}
ng.onchange=()=>{try{localStorage.setItem('ng',ng.value)}catch(e){}};
async function nap(){D=await (await fetch('/api/data?t='+T)).json();ve()}
function mauHtml(v){if(!D.mau[v])return '';return `<div class="mau">${D.mau[v].slice(0,2).map(f=>`<img src="${img(f)}" loading="lazy">`).join('')}<small>Ảnh mẫu: ${v}</small></div>`}
function ve(){const loc=document.getElementById('loc').value;const n=Object.keys(D.nhan).length;
document.getElementById('dem').textContent=`${n}/${D.anh.length} đã xác nhận`;document.getElementById('tien').style.width=(100*n/D.anh.length)+'%';
const nghi=a=>((D.goi_y[a.id]||{}).can_xem||[]).length>0;
const ds=D.anh.filter(a=>loc==='tat'||(loc==='xem'&&nghi(a)&&!D.nhan[a.id])||(loc==='chua'&&!D.nhan[a.id])||(loc==='la'&&a.de_xuat===D.NGUOI_LA)||(loc==='quen'&&a.de_xuat!==D.NGUOI_LA)).sort((x,y)=>nghi(y)-nghi(x));
const soNghi=D.anh.filter(a=>nghi(a)&&!D.nhan[a.id]).length;document.querySelector('#loc option[value=xem]').textContent=`Cần xem kỹ (${soNghi})`;
document.getElementById('tatca').textContent=`Xác nhận tất cả còn lại (${D.anh.length-n})`;
const opts=[D.NGUOI_LA,D.BO_QUA,...D.nguoi];
document.getElementById('ds').innerHTML=ds.map(a=>{const da=D.nhan[a.id];const hien=da?da.label:a.de_xuat;
const g=D.goi_y[a.id]||{};const ly=g.can_xem||[];const khac=g.tam&&g.tam!==hien?g.tam:(g.knn&&g.knn!==hien?g.knn:null);
return `<div class="c ${da?'xong':''} ${ly.length&&!da?'nghi':''}" id="c${a.id}"><div class="anh"><img class="t" src="${img(a.file)}" loading="lazy">
<div id="m${a.id}">${mauHtml(hien)}</div></div>
<div class="meta">#${a.id} · ${new Date(a.t).toLocaleString('vi-VN')} ${a.camera&&a.camera!=='[object Object]'?' · '+a.camera:''} · hệ thống: ${a.he_thong}</div>
<div>${da?'Đã xác nhận':'Nhãn gán sẵn'}: <span class="tag ${cls(hien)}">${ten(hien)}</span>${da?` <span class="meta">(${da.nguoi})</span>`:''}</div>
${ly.length?`<div class="ly">${ly.map(x=>`<span>${x}</span>`).join('')}</div>`:''}
${g.ung_vien&&g.ung_vien.length&&ly.length?`<div class="ung">Giống nhất: ${g.ung_vien.map(u=>`${u.ten} ${u.diem.toFixed(2)}`).join(' · ')}</div>`:''}
<div class="row"><button class="ok" onclick="luu('${a.id}',null)">Đúng</button>${khac&&!da?`<button onclick="doi('${a.id}','${khac}')">Chọn: ${ten(khac)}</button>`:''}
<select onchange="doi('${a.id}',this.value)"><option value="">Chọn khác…</option>${opts.map(o=>`<option value="${o}">${ten(o)}</option>`).join('')}</select></div></div>`}).join('')||'<p style="padding:16px">Không còn ảnh nào trong bộ lọc này.</p>'}
function doi(id,v){if(!v)return;document.getElementById('m'+id).innerHTML=mauHtml(v);luu(id,v)}
async function luu(id,v){if(!ng.value.trim()){alert('Nhập tên người gán trước.');ng.focus();return}
const a=D.anh.find(x=>x.id===id);const label=v||(D.nhan[id]?D.nhan[id].label:a.de_xuat);
const r=await fetch('/api/nhan?t='+T,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,label,nguoi:ng.value.trim()})});
if(!r.ok){alert('Không lưu được: '+r.status);return}D.nhan[id]={label,nguoi:ng.value.trim()};
if(document.getElementById('loc').value==='chua')document.getElementById('c'+id).remove();else ve();
const n=Object.keys(D.nhan).length;document.getElementById('dem').textContent=`${n}/${D.anh.length} đã xác nhận`;document.getElementById('tien').style.width=(100*n/D.anh.length)+'%'}
async function xacNhanHet(){if(!ng.value.trim()){alert('Nhập tên người gán trước.');ng.focus();return}
const con=D.anh.filter(a=>!D.nhan[a.id]);if(!con.length){alert('Đã xác nhận hết.');return}
const nghiCon=con.filter(a=>((D.goi_y[a.id]||{}).can_xem||[]).length).length;
if(!confirm(`Xác nhận ${con.length} ảnh còn lại theo nhãn gán sẵn?`+(nghiCon?`\n\nCòn ${nghiCon} ảnh "cần xem kỹ" chưa xem — chúng cũng sẽ được xác nhận theo nhãn gán sẵn.`:'')))return;
const r=await fetch('/api/nhan-nhieu?t='+T,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nguoi:ng.value.trim(),ds:con.map(a=>({id:a.id,label:a.de_xuat}))})});
if(!r.ok){alert('Không lưu được: '+r.status);return}con.forEach(a=>D.nhan[a.id]={label:a.de_xuat,nguoi:ng.value.trim()});ve();alert('Đã xác nhận '+con.length+' ảnh.')}
document.getElementById('loc').onchange=ve;nap();
</script></body></html>"""


class XuLy(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _ok(self):
        u = urlparse(self.path)
        if parse_qs(u.query).get("t", [""])[0] != MA:
            # Thông báo KHÔNG dấu: send_error ghi nó vào dòng trạng thái HTTP bằng
            # latin-1 — chữ có dấu làm lỗi mã hoá và kết nối bị cắt, không ra 403.
            self.send_error(403, "Forbidden: wrong or missing token")
            return None
        return u

    def _gui(self, ma, kieu, noi_dung):
        self.send_response(ma)
        self.send_header("Content-Type", kieu)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(noi_dung)

    def do_GET(self):
        u = self._ok()
        if not u:
            return
        if u.path == "/":
            return self._gui(200, "text/html; charset=utf-8", TRANG.encode())
        if u.path == "/api/data":
            return self._gui(200, "application/json", json.dumps(du_lieu(), ensure_ascii=False).encode())
        if u.path.startswith("/img/"):
            rel = os.path.normpath(u.path[5:])
            if rel.startswith("..") or not (rel.startswith("anh/") or rel.startswith("kho/")):
                return self.send_error(404)
            p = os.path.join(B.THU_MUC, rel)
            if not os.path.isfile(p):
                return self.send_error(404)
            with open(p, "rb") as f:
                return self._gui(200, "image/jpeg", f.read())
        self.send_error(404)

    def do_POST(self):
        u = self._ok()
        if u and u.path == "/api/nhan-nhieu":
            return self._nhieu()
        if not u or u.path != "/api/nhan":
            return None if not u else self.send_error(404)
        try:
            d = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            id_, label, nguoi = str(d["id"]), str(d["label"]), str(d["nguoi"]).strip()
        except Exception:
            return self.send_error(400)
        hop_le = {a["id"] for a in B.doc_json(B.MANIFEST)["anh"]}
        nhan_hop_le = {B.NGUOI_LA, B.BO_QUA, *{it["label"] for it in B.doc_json(B.KHO_JSON)}}
        if id_ not in hop_le or label not in nhan_hop_le or not nguoi:
            return self.send_error(400)
        n = ghi_nhan(id_, label, nguoi)
        self._gui(200, "application/json", json.dumps({"ok": True, "da_xac_nhan": n}).encode())


def _nhieu_xu_ly(self):
    try:
        d = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        nguoi = str(d["nguoi"]).strip()
        ds = [(str(x["id"]), str(x["label"])) for x in d["ds"]]
    except Exception:
        return self.send_error(400)
    hop_le = {a["id"] for a in B.doc_json(B.MANIFEST)["anh"]}
    nhan_hop_le = {B.NGUOI_LA, B.BO_QUA, *{it["label"] for it in B.doc_json(B.KHO_JSON)}}
    if not nguoi or not ds or any(i not in hop_le or l not in nhan_hop_le for i, l in ds):
        return self.send_error(400)
    n = ghi_nhieu(ds, nguoi)
    self._gui(200, "application/json", json.dumps({"ok": True, "da_xac_nhan": n}).encode())


XuLy._nhieu = _nhieu_xu_ly


def ip_lan():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cong", type=int, default=8095)
    ap.add_argument("--mang", action="store_true", help="cho máy khác cùng mạng LAN truy cập")
    a = ap.parse_args()
    if not B.doc_json(B.MANIFEST):
        raise SystemExit("Chưa có bộ thử. Chạy: scripts/kpi/tao-bo-thu.py")
    sv = ThreadingHTTPServer(("0.0.0.0" if a.mang else "127.0.0.1", a.cong), XuLy)
    if a.mang:
        print(f"Trang gán nhãn (mạng LAN):  http://{ip_lan()}:{a.cong}/?t={MA}")
    print(f"Trên máy này:               http://localhost:{a.cong}/?t={MA}")
    print("Ctrl+C để dừng. Nhãn lưu ở", B.NHAN)
    try:
        sv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
