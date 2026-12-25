---
description: Pruva 3D denizcilik oyunu için Rapier3D fizik motoru, How to Fish tarzı eşya etkileşimi ve tek-dosya derleme kuralları.
---

# Pruva Proje Kuralları

## 1. Tek Dosya Derleme & Fizik Altyapısı
- Oyun `npm run build` (`build.mjs` / `esbuild`) ile tek bağımsız `Pruva.html` olarak derlenir; harici `.wasm` veya sunucu gerektiren dinamik dosya yüklemeleri ekleme.
- 3D fizik simülasyonu için **`@dimforge/rapier3d-compat`** (inline WASM) kullan; tüm fırlatılabilir/bırakılabilir dinamik cisimlerde tünel geçmesini önlemek için CCD (`setCcdEnabled(true)`) aktif olmalı.
- Statik dünya collider'ları (`terrain.js`) oyuncu yarıçapı (`RP = 0.30`) şişirmesi olmadan üretilmeli; hareketli/sallanan tekne güverteleri `kinematicPositionBased` rijit cisim olarak her fizik adımında tekne pozuyla senkronize edilmeli.

## 2. How to Fish Eşya & Olta Durum Makinesi
- **Balık Yakalama:** Tutulan balık doğrudan envantere/hotbar'a EKLENMEZ; olta kancasında sarkaç fiziğiyle asılı kalır (`hooked`).
- **`F` Tuşu:** Kancada balık varken `F` balığı kancadan salıp fiziksel olarak dünyaya düşürür; balık yokken `F` oltayı çıkarır/kaldırır. Kancadaki balık salınmadan yeni atış yapılmaz.
- **Serbest El (`E`):** Yerdeki fiziksel eşyaya veya market rafındaki ürüne `E` basıldığında eşya hotbar'a girmez, doğrudan **serbest ele** alınır.
- **Hotbar (`1–4`):**
  - Serbest elde eşya varken **boş** bir `1–4` yuvasına basılınca eşya o yuvaya yerleşir (el boşalır); tekrar aynı yuvaya basılınca eşya yuvadan silinmeden ele gelir.
  - Serbest elde eşya varken **dolu** bir yuvaya basılınca mevcut eşya ile takas edilir (tekil eşya serbest ele, çoklu yığın çantaya geçer); kilitli `Olta` yuvasına basılırsa serbest eşya önüne bırakılır ve olta seçilir.
- **Şarjlı Bırakma / Fırlatma (`Q`):** `Q` basılı tutma süresine göre önüne bırakma (kısa basış) veya ileri fırlatma (uzun basış) uygular; hotbar'dan seçiliyse yuvadan düşer ve dünyada Rapier3D rijit cismi olarak doğar.
- **Balık Satışı:** Balıkçıda `E` basıldığında öncelikle eldeki balık, tezgâh çevresindeki (4 m) fiziksel balıklar ve ardından envanterdeki balıklar satılır.

## 3. Kullanıcı Ayarları (Çift Modlu Fizik)
- Ayarlar > Genel sekmesinde şu iki fizik tercihi daima korunmalı ve `localStorage` (`pruva.physics.v1`) ile kalıcı olmalıdır:
  1. **Elde Eşya Fiziği:** `Yaylı (Spring-Damper)` (`spring`) ↔ `Yumuşak (Lerp)` (`lerp`) (kamera dönüşü, hareket ve eşya ağırlığına göre atalet — eşya elde sabit/"put gibi" durmamalı).
  2. **Dünya Eşya Fiziği:** `Canlı Deniz Fiziği` (`calm`) ↔ `Kaotik (How to Fish)` (`chaotic`) (sekme, sürtünme ve balık çırpınma enerjisi).
