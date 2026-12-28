package vn.airc.khunghinh

import android.content.Context
import android.graphics.SurfaceTexture
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Surface
import android.view.TextureView
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * Điện thoại nối THẲNG camera IP qua RTSP (ExoPlayer), không qua iMac.
 *
 * Hình được vẽ lên một TextureView; JS gọi chup() để lấy khung đang hiện dưới dạng
 * RGBA rồi chạy mô hình bằng ONNX Runtime trên máy. Mỗi lần TextureView nhận khung
 * mới thì tăng bộ đếm, nhờ đó JS biết khung có mới không và đã bao lâu không có hình
 * (để đo phát hiện mất kết nối).
 *
 * Mất kết nối: ExoPlayer báo lỗi (hoặc 6 s không có khung) thì tự mở lại sau 1,5 s,
 * lặp mãi cho tới khi camera có lại.
 */
@OptIn(UnstableApi::class)
class RtspView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onTrangThai by EventDispatcher<Map<String, Any?>>()
  private val tv = TextureView(context)
  private val tay = Handler(Looper.getMainLooper())

  private var surface: Surface? = null
  private var player: ExoPlayer? = null
  private var url: String? = null
  var tcp: Boolean = true

  @Volatile private var soKhung = 0
  @Volatile private var lucKhung = 0L
  private var lucMo = 0L
  private var soLanMo = 0
  private var vw = 0
  private var vh = 0

  private val thuLai = Runnable { moLai() }
  private val canh: Runnable = object : Runnable {
    override fun run() {
      val nay = SystemClock.elapsedRealtime()
      if (url != null && surface != null && nay - maxOf(lucKhung, lucMo) > 6000) {
        bao("loi", "không có khung 6 s, mở lại")
        moLai()
      }
      tay.postDelayed(this, 2000)
    }
  }

  init {
    addView(tv, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    // Tự giữ SurfaceTextureListener (không giao TextureView cho ExoPlayer) để đếm
    // được từng khung trong onSurfaceTextureUpdated.
    tv.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
      override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
        surface = Surface(st)
        if (player == null) batDau() else player?.setVideoSurface(surface)
      }
      override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) {}
      override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
        player?.clearVideoSurface()
        surface?.release()
        surface = null
        return true
      }
      override fun onSurfaceTextureUpdated(st: SurfaceTexture) {
        soKhung++
        lucKhung = SystemClock.elapsedRealtime()
      }
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    tay.removeCallbacks(canh)
    tay.postDelayed(canh, 2000)
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    huy()
  }

  fun datUrl(u: String?) {
    val moi = u?.trim()?.takeIf { it.isNotEmpty() }
    if (moi == url) return
    url = moi
    soKhung = 0
    lucKhung = 0L
    moLai()
  }

  private fun bao(loai: String, ghiChu: String) {
    onTrangThai(
      mapOf(
        "loai" to loai,
        "ghi_chu" to DongGoi.anMatKhau(ghiChu, url),
        "w" to vw, "h" to vh, "so_khung" to soKhung, "so_lan_mo" to soLanMo,
      )
    )
  }

  private fun batDau() {
    val u = url ?: return
    val s = surface ?: return
    if (player != null) return
    // Bộ đệm nhỏ: đây là hình trực tiếp, cần độ trễ thấp hơn là phát mượt.
    val nap = DefaultLoadControl.Builder().setBufferDurationsMs(1000, 2000, 250, 500).build()
    val p = ExoPlayer.Builder(context).setLoadControl(nap).build()
    p.addListener(object : Player.Listener {
      override fun onPlayerError(error: PlaybackException) {
        bao("loi", "${error.errorCodeName}: ${error.cause?.message ?: error.message ?: ""}")
        tay.removeCallbacks(thuLai)
        tay.postDelayed(thuLai, 1500)
      }
      override fun onPlaybackStateChanged(state: Int) {
        when (state) {
          Player.STATE_BUFFERING -> bao("dang_tai", "")
          Player.STATE_READY -> bao("san_sang", "")
          Player.STATE_ENDED -> {
            bao("loi", "luồng kết thúc")
            tay.removeCallbacks(thuLai)
            tay.postDelayed(thuLai, 1500)
          }
          else -> {}
        }
      }
      override fun onVideoSizeChanged(videoSize: VideoSize) {
        if (videoSize.width > 0 && videoSize.height > 0) {
          vw = videoSize.width
          vh = videoSize.height
          bao("kich_thuoc", "")
        }
      }
    })
    val nguon = RtspMediaSource.Factory()
      .setForceUseRtpTcp(tcp)
      .setTimeoutMs(3000)
      .createMediaSource(MediaItem.fromUri(u))
    p.setMediaSource(nguon)
    p.setVideoSurface(s)
    p.playWhenReady = true
    p.prepare()
    player = p
    lucMo = SystemClock.elapsedRealtime()
    soLanMo++
  }

  private fun moLai() {
    tay.removeCallbacks(thuLai)
    player?.release()
    player = null
    batDau()
  }

  /** Khung đang hiện, thu về cạnh dài tối đa [maxCanh]. Phải chạy trên luồng giao diện. */
  fun chup(maxCanh: Int): ByteArray {
    val msCu = if (lucKhung == 0L) -1 else (SystemClock.elapsedRealtime() - lucKhung).toInt()
    if (vw <= 0 || vh <= 0 || surface == null || soKhung == 0) return DongGoi.rong(soKhung, msCu)
    val tl = minOf(1.0, maxCanh.toDouble() / maxOf(vw, vh))
    val w = (vw * tl).toInt().coerceAtLeast(1)
    val h = (vh * tl).toInt().coerceAtLeast(1)
    val bmp = tv.getBitmap(w, h) ?: return DongGoi.rong(soKhung, msCu)
    return try { DongGoi.tuBitmap(bmp, soKhung, msCu) } finally { bmp.recycle() }
  }

  fun huy() {
    tay.removeCallbacks(canh)
    tay.removeCallbacks(thuLai)
    player?.release()
    player = null
  }
}
