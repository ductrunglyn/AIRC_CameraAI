package vn.airc.khunghinh

import android.content.Context
import android.os.SystemClock
import android.util.Size
import android.view.ViewGroup
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Camera của chính điện thoại (CameraX). Preview để người dùng xem; ImageAnalysis
 * cho khung RGBA 1280x720 (đã xoay đúng chiều) để chạy mô hình trên máy.
 *
 * Chỉ chép khung khi JS cần: chup() lấy khung đã chép sẵn rồi đặt cờ để khung KẾ
 * TIẾP được chép trong lúc JS xử lý khung này (tải trước, như chế độ luồng cũ).
 * Nhờ vậy không tốn chép 30 khung/giây khi mô hình chỉ xử lý được vài khung.
 */
class CameraMayView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onTrangThai by EventDispatcher<Map<String, Any?>>()
  private val pv = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FIT_CENTER
  }
  private val thucThi = Executors.newSingleThreadExecutor()
  private val khoa = Object()

  private var matTruoc = false
  private var provider: ProcessCameraProvider? = null

  // Khung đã chép sẵn (được bảo vệ bởi khoa)
  private var buf: ByteArray? = null
  private var bw = 0
  private var bh = 0
  private var coMoi = false
  @Volatile private var muon = true
  private var cho: CountDownLatch? = null

  @Volatile private var soKhung = 0
  @Volatile private var lucKhung = 0L

  init {
    addView(pv, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    moCamera()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    huy()
  }

  fun datMatTruoc(v: Boolean) {
    if (v == matTruoc) return
    matTruoc = v
    if (isAttachedToWindow) moCamera()
  }

  private fun bao(loai: String, ghiChu: String) {
    onTrangThai(mapOf("loai" to loai, "ghi_chu" to ghiChu, "w" to bw, "h" to bh, "so_khung" to soKhung))
  }

  private fun moCamera() {
    val chu = appContext.currentActivity as? LifecycleOwner
    if (chu == null) {
      bao("loi", "Không có màn hình để gắn camera")
      return
    }
    val tuongLai = ProcessCameraProvider.getInstance(context)
    tuongLai.addListener({
      try {
        val p = tuongLai.get()
        provider = p
        p.unbindAll()
        // Cùng tỉ lệ 16:9 cho cả preview lẫn khung phân tích để hai bên trùng khung nhìn.
        val chon = ResolutionSelector.Builder()
          .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
          .setResolutionStrategy(ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
          .build()
        val preview = Preview.Builder().setResolutionSelector(chon).build()
        preview.setSurfaceProvider(pv.surfaceProvider)
        val phanTich = ImageAnalysis.Builder()
          .setResolutionSelector(chon)
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
          .setOutputImageRotationEnabled(true)
          .build()
        phanTich.setAnalyzer(thucThi) { img -> nhan(img) }
        val sel = if (matTruoc) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
        p.bindToLifecycle(chu, sel, preview, phanTich)
        bao("san_sang", "")
      } catch (e: Exception) {
        bao("loi", e.message ?: e.toString())
      }
    }, ContextCompat.getMainExecutor(context))
  }

  private fun nhan(img: ImageProxy) {
    try {
      soKhung++
      lucKhung = SystemClock.elapsedRealtime()
      if (!muon) return
      val mp = img.planes[0]
      val w = img.width
      val h = img.height
      val buoc = mp.rowStride
      val src = mp.buffer
      synchronized(khoa) {
        val can = w * h * 4
        val b = buf?.takeIf { it.size == can } ?: ByteArray(can).also { buf = it }
        if (buoc == w * 4) {
          src.rewind()
          src.get(b, 0, can)
        } else {
          for (y in 0 until h) {
            src.position(y * buoc)
            src.get(b, y * w * 4, w * 4)
          }
        }
        bw = w
        bh = h
        coMoi = true
        muon = false
        cho?.countDown()
      }
    } catch (e: Exception) {
      bao("loi", e.message ?: e.toString())
    } finally {
      img.close()
    }
  }

  /** Khung mới nhất (RGBA, đã xoay đúng chiều). Chờ tối đa 1 s nếu chưa có khung mới. */
  fun chup(maxCanh: Int): ByteArray {
    var latch: CountDownLatch? = null
    synchronized(khoa) {
      if (!coMoi) {
        latch = CountDownLatch(1).also { cho = it }
        muon = true
      }
    }
    latch?.await(1000, TimeUnit.MILLISECONDS)
    synchronized(khoa) {
      cho = null
      val msCu = if (lucKhung == 0L) -1 else (SystemClock.elapsedRealtime() - lucKhung).toInt()
      val b = buf
      if (!coMoi || b == null || bw == 0) return DongGoi.rong(soKhung, msCu)
      coMoi = false
      val out = DongGoi.tuRgba(b, bw, bh, soKhung, msCu)
      muon = true // tải trước khung kế tiếp trong lúc JS xử lý khung này
      // maxCanh: khung phân tích đã là ~1280x720 nên không thu nhỏ thêm.
      return out
    }
  }

  fun huy() {
    try {
      provider?.unbindAll()
    } catch (_: Exception) {
    }
    synchronized(khoa) { cho?.countDown() }
  }
}
