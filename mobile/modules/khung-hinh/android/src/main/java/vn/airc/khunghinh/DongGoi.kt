package vn.airc.khunghinh

import android.graphics.Bitmap
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Gói một khung để trả về JS trong MỘT mảng byte (một lần chép qua JSI):
 *
 *   16 byte đầu (little-endian int32): rộng, cao, số khung nguồn đã nhận,
 *   số ms kể từ khung nguồn gần nhất (-1 = chưa có khung nào);
 *   sau đó là điểm ảnh RGBA 8 bit, rộng x cao x 4.
 *
 * rộng = 0 nghĩa là chưa có hình (chỉ có phần đầu).
 */
object DongGoi {
  const val DAU = 16

  private fun ghiDau(out: ByteArray, w: Int, h: Int, soKhung: Int, msCu: Int) {
    ByteBuffer.wrap(out, 0, DAU).order(ByteOrder.LITTLE_ENDIAN)
      .putInt(w).putInt(h).putInt(soKhung).putInt(msCu)
  }

  fun rong(soKhung: Int, msCu: Int): ByteArray {
    val out = ByteArray(DAU)
    ghiDau(out, 0, 0, soKhung, msCu)
    return out
  }

  /** Bitmap ARGB_8888: trong bộ nhớ các byte nằm theo thứ tự R, G, B, A. */
  fun tuBitmap(bmp: Bitmap, soKhung: Int, msCu: Int): ByteArray {
    val w = bmp.width
    val h = bmp.height
    val out = ByteArray(DAU + w * h * 4)
    bmp.copyPixelsToBuffer(ByteBuffer.wrap(out, DAU, w * h * 4))
    ghiDau(out, w, h, soKhung, msCu)
    return out
  }

  fun tuRgba(rgba: ByteArray, w: Int, h: Int, soKhung: Int, msCu: Int): ByteArray {
    val out = ByteArray(DAU + w * h * 4)
    System.arraycopy(rgba, 0, out, DAU, w * h * 4)
    ghiDau(out, w, h, soKhung, msCu)
    return out
  }

  /** Chuỗi kết nối RTSP có thể chứa mật khẩu: không bao giờ để nó lọt vào thông báo lỗi. */
  fun anMatKhau(s: String, url: String?): String {
    var r = s
    if (!url.isNullOrEmpty()) r = r.replace(url, "<địa chỉ camera>")
    return r.replace(Regex("(?i)(rtsps?://)[^/@\\s]*@"), "$1***@")
  }
}
