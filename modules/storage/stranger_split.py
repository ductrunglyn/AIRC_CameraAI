"""Tách nhãn người lạ bị trộn và gộp nhãn trùng — theo LIÊN KẾT TRUNG BÌNH (10/11/2026).

Hai bước cũ đều so TÂM (trung bình mọi ảnh của nhãn) rồi gộp dây chuyền (A giống B,
B giống C thì A–C về một nhãn dù A và C chẳng giống nhau). Tâm của nhãn đã trộn
nhiều người là "khuôn mặt trung bình", giống ai cũng vừa vừa, nên càng hút thêm
người — "Người lạ 43" thành 4 người.

Ở đây độ giống của hai cụm = trung bình MỌI cặp (một phần tử bên này, một bên kia),
và sau mỗi lần gộp thì tính lại với cụm mới — không có dây chuyền.

Ngưỡng (cùng thang đo ngày 1/10/2026 trong stranger_registry.py: cùng người hai ảnh
bất kỳ trung vị 0,63 / phân vị 5% 0,40; khác người cao nhất 0,27):
  TÁCH  hai nhóm lượt trong cùng nhãn có liên kết trung bình < 0,30 — chắc chắn
        khác người (vùng 0,30–0,45 không đủ chắc, để nguyên).
  GỘP   hai nhãn có liên kết trung bình ≥ 0,50.
"""
import os

import numpy as np

NGUONG_TACH = float(os.environ.get("STRANGER_SPLIT_BELOW", "0.30"))
NGUONG_GOP = float(os.environ.get("STRANGER_CLUSTER_MERGE", "0.50"))


def _chuan(v):
    v = np.asarray(v, np.float32).ravel()
    return v / (np.linalg.norm(v) + 1e-10)


def cum_trung_binh(nhom, nguong):
    """nhom: danh sách nhóm, mỗi nhóm là danh sách vector. Gộp dần các nhóm theo
    liên kết trung bình cho tới khi không còn cặp nào ≥ nguong.
    Trả về danh sách cụm, mỗi cụm là danh sách CHỈ SỐ nhóm (theo thứ tự tăng)."""
    cum = [[i] for i, g in enumerate(nhom) if len(g)]
    rong = [[i] for i, g in enumerate(nhom) if not len(g)]
    if len(cum) < 2:
        return cum + rong
    X = np.stack([_chuan(v) for g in nhom for v in g])
    chu = np.concatenate([[i] * len(g) for i, g in enumerate(nhom)]).astype(int)
    Sx = X @ X.T
    # Tổng độ giống và số cặp giữa từng cặp NHÓM — gộp cụm chỉ là cộng các khối.
    n = len(nhom)
    T = np.zeros((n, n), np.float64)
    np.add.at(T, (chu[:, None], chu[None, :]), Sx)
    dem = np.array([len(g) for g in nhom], np.float64)
    while len(cum) >= 2:
        tot, cap = -2.0, None
        for a in range(len(cum)):
            for b in range(a + 1, len(cum)):
                s = T[np.ix_(cum[a], cum[b])].sum() / (dem[cum[a]].sum() * dem[cum[b]].sum())
                if s > tot:
                    tot, cap = s, (a, b)
        if tot < nguong:
            break
        a, b = cap
        cum[a] = sorted(cum[a] + cum[b])
        del cum[b]
    return cum + rong


def tach_nhan(luot_embs):
    """luot_embs: [[vector ảnh mặt...] của từng lượt], lượt CŨ NHẤT trước.

    Trả về (chinh, phu): chinh = chỉ số các lượt giữ nhãn cũ (cụm đông nhất, hoà
    thì cụm có lượt cũ nhất; lượt không có ảnh nào cũng ở đây), phu = danh sách
    các cụm cần nhãn mới."""
    # Mỗi lượt đại diện bằng trung bình ảnh của nó — một lượt là một người (bộ
    # bám vết), và trung bình vài ảnh vững hơn từng ảnh lẻ.
    dai_dien = [[_chuan(np.mean([_chuan(v) for v in g], 0))] if len(g) else [] for g in luot_embs]
    cum = cum_trung_binh(dai_dien, NGUONG_TACH)
    co_anh = [c for c in cum if len(dai_dien[c[0]])]
    khong = [i for c in cum if not len(dai_dien[c[0]]) for i in c]
    if len(co_anh) <= 1:
        return sorted([i for c in cum for i in c]), []
    co_anh.sort(key=lambda c: (-len(c), c[0]))
    return sorted(co_anh[0] + khong), co_anh[1:]
