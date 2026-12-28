package vn.airc.khunghinh

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Hai nguồn hình cho AI chạy trên điện thoại: camera IP (RTSP) và camera của máy. */
class KhungHinhModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KhungHinh")

    View(RtspView::class) {
      Events("onTrangThai")
      Prop("tcp") { view: RtspView, tcp: Boolean? -> view.tcp = tcp ?: true }
      Prop("url") { view: RtspView, url: String? -> view.datUrl(url) }
      // TextureView.getBitmap phải chạy trên luồng giao diện.
      AsyncFunction("chup") { view: RtspView, maxCanh: Int -> view.chup(maxCanh) }.runOnQueue(Queues.MAIN)
      OnViewDestroys { view: RtspView -> view.huy() }
    }

    View(CameraMayView::class) {
      Events("onTrangThai")
      Prop("matTruoc") { view: CameraMayView, v: Boolean? -> view.datMatTruoc(v ?: false) }
      AsyncFunction("chup") { view: CameraMayView, maxCanh: Int -> view.chup(maxCanh) }
      OnViewDestroys { view: CameraMayView -> view.huy() }
    }
  }
}
