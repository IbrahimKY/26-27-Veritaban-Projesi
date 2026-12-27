(() => {
  const aktifOturum = oturum.al();
  if (!aktifOturum?.token) {
    window.location.replace('index.html?giris=1');
    return;
  }

  const kullanici = aktifOturum.kullanici;
  const $ = (id) => document.getElementById(id);
  const icerik = $('panelIcerik');
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  const PERSONEL_SEKMELERI = [
    ['bugun', 'Bugün'],
    ['rezervasyonlar', 'Rezervasyonlar'],
    ['konaklayanlar', 'Konaklayanlar'],
    ['odalar', 'Odalar'],
  ];
  const SEKMELER = {
    misafir: [['rezervasyonlarim', 'Rezervasyonlarım']],
    resepsiyon: PERSONEL_SEKMELERI,
    yonetici: [...PERSONEL_SEKMELERI, ['rapor', 'Rapor'], ['sezonlar', 'Sezon fiyatları'], ['oteller', 'Otel yönetimi'], ['loglar', 'İşlem logu']],
  };
  const ROL_ADLARI = { misafir: 'Misafir paneli', resepsiyon: 'Resepsiyon paneli', yonetici: 'Yönetici paneli' };
  const ROL_ETIKETLERI = { resepsiyon: 'Resepsiyon', yonetici: 'Yönetici' };

  let seciliOtelId = kullanici.otel_id;
  let aktifSekme = null;

  // Yönetici otel seçebildiği için personel isteklerine seçili otel eklenir.
  const otelli = (yol) => (kullanici.rol === 'yonetici' && seciliOtelId
    ? `${yol}${yol.includes('?') ? '&' : '?'}otel_id=${seciliOtelId}` : yol);

  const durumRozeti = (durum) => {
    const sinif = { Bekliyor: 'badge-warn', Konaklıyor: 'badge-ok', Tamamlandı: 'badge-muted', İptal: 'badge-danger', Boş: 'badge-ok', Dolu: 'badge-danger', Temizlikte: 'badge-warn', Yayında: 'badge-ok', Pasif: 'badge-muted' }[durum] || 'badge-muted';
    return `<span class="badge ${sinif}">${escapeHtml(durum)}</span>`;
  };

  const tablo = (basliklar, satirlar, bosMesaj) => (satirlar.length
    ? `<div class="table-wrap"><table class="data-table"><thead><tr>${basliklar.map((b) => `<th>${b}</th>`).join('')}</tr></thead><tbody>${satirlar.join('')}</tbody></table></div>`
    : `<p class="empty-state">${bosMesaj}</p>`);

  function yukleniyor() {
    icerik.innerHTML = '<p class="loading-text">Yükleniyor…</p>';
  }

  function hataGoster(hata) {
    icerik.innerHTML = `<p class="empty-state">${escapeHtml(hata.message)}</p>`;
    if (!oturum.al()) setTimeout(() => window.location.replace('index.html?giris=1'), 1200);
  }

  // ---------- Misafir ----------
  async function rezervasyonlarim() {
    const liste = await api('/rezervasyonlar');
    const aktif = liste.filter((r) => r.durum === 'Bekliyor' || r.durum === 'Konaklıyor');
    const gecmis = liste.filter((r) => r.durum === 'Tamamlandı');
    const iptal = liste.filter((r) => r.durum === 'İptal');
    const satir = (r, islemler) => `
        <tr>
          <td>#${r.rezervasyon_id}</td><td>${escapeHtml(r.otel_adi)}</td><td>${escapeHtml(r.oda_tipi)}</td>
          <td>${tarihYaz(r.gercek_giris || r.giris_tarihi)} – ${tarihYaz(r.gercek_cikis || r.cikis_tarihi)}</td><td>${r.kisi_sayisi}</td><td>${r.oda_no ?? '—'}</td>
          <td>${durumRozeti(r.durum)}</td>
          ${islemler ? `<td class="actions">${r.durum === 'Bekliyor' ? `<button class="mini-button" data-duzenle="${r.rezervasyon_id}">Değiştir</button><button class="mini-button danger" data-iptal="${r.rezervasyon_id}">İptal et</button>` : ''}</td>` : ''}
        </tr>`;
    const basliklar = ['No', 'Otel', 'Oda tipi', 'Tarihler', 'Kişi', 'Oda', 'Durum'];
    icerik.innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><span>Yaklaşan ve devam eden</span><strong>${aktif.length}</strong></div>
        <div class="stat-tile"><span>Geçmiş konaklamalar</span><strong>${gecmis.length}</strong></div>
        <div class="stat-tile"><span>İptal edilen</span><strong>${iptal.length}</strong></div>
      </div>
      <div class="section-row"><h2 class="panel-subtitle">Yaklaşan ve devam eden rezervasyonlar</h2><a class="button button-primary" href="index.html#arama">Yeni rezervasyon</a></div>
      ${tablo([...basliklar, ''], aktif.map((r) => satir(r, true)), 'Yaklaşan rezervasyonunuz yok.')}
      <h2 class="panel-subtitle">Geçmiş konaklamalar</h2>
      ${tablo(basliklar, gecmis.map((r) => satir(r, false)), 'Henüz tamamlanmış bir konaklamanız yok.')}
      ${iptal.length ? `<h2 class="panel-subtitle">İptal edilenler</h2>${tablo(basliklar, iptal.map((r) => satir(r, false)), '')}` : ''}`;
    rezervasyonIslemleriniBagla(liste);
  }

  function rezervasyonIslemleriniBagla(liste) {
    icerik.querySelectorAll('[data-duzenle]').forEach((d) => d.addEventListener('click', () => {
      rezervasyonDuzenle(liste.find((r) => r.rezervasyon_id === Number(d.dataset.duzenle)));
    }));
    icerik.querySelectorAll('[data-iptal]').forEach((d) => d.addEventListener('click', async () => {
      if (!window.confirm(`#${d.dataset.iptal} numaralı rezervasyon iptal edilsin mi?`)) return;
      try {
        await api(`/rezervasyonlar/${d.dataset.iptal}`, { method: 'DELETE' });
        showToast('Rezervasyon iptal edildi.');
        sekmeAc(aktifSekme);
      } catch (hata) { showToast(hata.message, 'hata'); }
    }));
    icerik.querySelectorAll('[data-checkin]').forEach((d) => d.addEventListener('click', () => {
      checkinModali(liste.find((r) => r.rezervasyon_id === Number(d.dataset.checkin)) || { rezervasyon_id: Number(d.dataset.checkin) });
    }));
  }

  function rezervasyonDuzenle(r) {
    const modal = modalAc(`Rezervasyon #${r.rezervasyon_id}`, `
      <form class="form-grid">
        <label class="form-field"><span>Giriş tarihi</span><input type="date" name="giris_tarihi" value="${r.giris_tarihi}" min="${gunStr(0)}" required /></label>
        <label class="form-field"><span>Çıkış tarihi</span><input type="date" name="cikis_tarihi" value="${r.cikis_tarihi}" min="${gunStr(1)}" required /></label>
        <label class="form-field full"><span>Kişi sayısı</span><input type="number" name="kisi_sayisi" value="${r.kisi_sayisi}" min="1" max="10" required /></label>
        <p class="form-note full">Yeni tarihlerde oda müsait değilse değişiklik kabul edilmez.</p>
        <p class="form-error full" role="alert"></p>
        <button class="button button-primary full" type="submit">Kaydet</button>
      </form>`);
    modal.el.querySelector('form').addEventListener('submit', (olay) => {
      olay.preventDefault();
      formGonder(olay.target, async (veri) => {
        await api(`/rezervasyonlar/${r.rezervasyon_id}`, { method: 'PUT', body: { ...veri, kisi_sayisi: Number(veri.kisi_sayisi) } });
        modal.kapat();
        showToast('Rezervasyon güncellendi.');
        sekmeAc(aktifSekme);
      });
    });
  }

  // ---------- Resepsiyon ----------
  async function bugun() {
    const liste = await api(otelli('/resepsiyon/bugun'));
    const girisler = liste.filter((m) => m.islem_turu === 'Giriş');
    const cikislar = liste.filter((m) => m.islem_turu === 'Çıkış');
    const girisSatiri = (m) => `<tr><td>#${m.rezervasyon_id}</td><td>${escapeHtml(m.misafir_adisoyadi)}</td><td>${escapeHtml(m.oda_tipi)}</td>
      <td>${tarihYaz(m.cikis_tarihi)}</td><td>${m.oda_no ? `Oda ${m.oda_no} ${durumRozeti('Konaklıyor')}` : `<button class="mini-button" data-checkin="${m.rezervasyon_id}">Check-in yap</button>`}</td></tr>`;
    const cikisSatiri = (m) => `<tr><td>#${m.rezervasyon_id}</td><td>${escapeHtml(m.misafir_adisoyadi)}</td><td>${m.oda_no ?? '—'}</td>
      <td>${tarihYaz(m.giris_tarihi)}</td><td>${m.gercek_cikis ? durumRozeti('Tamamlandı') : m.oda_no ? `<button class="mini-button" data-checkout="${m.rezervasyon_id}">Check-out yap</button>` : 'Check-in yapılmadı'}</td></tr>`;
    icerik.innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><span>Bugünkü girişler</span><strong>${girisler.length}</strong></div>
        <div class="stat-tile"><span>Bugünkü çıkışlar</span><strong>${cikislar.length}</strong></div>
      </div>
      <h2 class="panel-subtitle">Giriş yapacaklar</h2>
      ${tablo(['No', 'Misafir', 'Oda tipi', 'Çıkış', 'İşlem'], girisler.map(girisSatiri), 'Bugün giriş yapacak misafir yok.')}
      <h2 class="panel-subtitle">Çıkış yapacaklar</h2>
      ${tablo(['No', 'Misafir', 'Oda', 'Giriş', 'İşlem'], cikislar.map(cikisSatiri), 'Bugün çıkış yapacak misafir yok.')}`;
    rezervasyonIslemleriniBagla([]);
    icerik.querySelectorAll('[data-checkout]').forEach((d) => d.addEventListener('click', () => checkoutModali(Number(d.dataset.checkout))));
  }

  async function rezervasyonlar(durum = 'bekleyen') {
    const liste = await api(otelli(`/rezervasyonlar?durum=${durum}`));
    const secenekler = [['bekleyen', 'Bekleyen'], ['konaklayan', 'Konaklayan'], ['tamamlanan', 'Tamamlanan'], ['iptal', 'İptal'], ['tumu', 'Tümü']];
    icerik.innerHTML = `
      <div class="panel-toolbar">
        <label class="inline-field">Durum <select id="durumFiltre">${secenekler.map(([d, ad]) => `<option value="${d}" ${d === durum ? 'selected' : ''}>${ad}</option>`).join('')}</select></label>
        <p>${liste.length} kayıt</p>
      </div>
      ${tablo(['No', 'Misafir', 'Telefon', 'Oda tipi', 'Tarihler', 'Kişi', 'Oda', 'Durum', ''], liste.map((r) => `
        <tr>
          <td>#${r.rezervasyon_id}</td><td>${escapeHtml(r.misafir_adi)}</td><td>${escapeHtml(r.telefon || '—')}</td><td>${escapeHtml(r.oda_tipi)}</td>
          <td>${tarihYaz(r.giris_tarihi)} – ${tarihYaz(r.cikis_tarihi)}</td><td>${r.kisi_sayisi}</td><td>${r.oda_no ?? '—'}</td><td>${durumRozeti(r.durum)}</td>
          <td class="actions">${r.durum === 'Bekliyor' ? `<button class="mini-button" data-checkin="${r.rezervasyon_id}">Check-in</button><button class="mini-button" data-duzenle="${r.rezervasyon_id}">Değiştir</button><button class="mini-button danger" data-iptal="${r.rezervasyon_id}">İptal</button>` : ''}</td>
        </tr>`), 'Bu durumda rezervasyon yok.')}`;
    $('durumFiltre').addEventListener('change', (olay) => sekmeAc('rezervasyonlar', olay.target.value));
    rezervasyonIslemleriniBagla(liste);
  }

  async function checkinModali(r) {
    try {
      const odalar = await api(`/odalar/checkin?rezervasyon_id=${r.rezervasyon_id}`);
      const modal = modalAc(`Check-in · Rezervasyon #${r.rezervasyon_id}`, odalar.length ? `
        <form class="form-grid">
          ${r.misafir_adi ? `<p class="form-note full"><strong>${escapeHtml(r.misafir_adi)}</strong> · ${escapeHtml(r.oda_tipi)} · ${tarihYaz(r.giris_tarihi)} – ${tarihYaz(r.cikis_tarihi)}</p>` : ''}
          <label class="form-field full"><span>Oda</span><select name="oda_no" required>${odalar.map((o) => `<option value="${o.oda_no}">Oda ${o.oda_no} · ${o.kat}. kat</option>`).join('')}</select></label>
          <p class="form-error full" role="alert"></p>
          <button class="button button-primary full" type="submit">Check-in yap</button>
        </form>` : '<p class="empty-state">Bu oda tipinde şu an boş (temiz) oda yok. Temizlikteki odaları "Odalar" sekmesinden hazır hale getirebilirsiniz.</p>');
      modal.el.querySelector('form')?.addEventListener('submit', (olay) => {
        olay.preventDefault();
        formGonder(olay.target, async (veri) => {
          await api('/konaklamalar', { method: 'POST', body: { rezervasyon_id: r.rezervasyon_id, oda_no: Number(veri.oda_no) } });
          modal.kapat();
          showToast(`Check-in yapıldı: oda ${veri.oda_no}.`);
          sekmeAc(aktifSekme);
        });
      });
    } catch (hata) { showToast(hata.message, 'hata'); }
  }

  async function konaklayanlar() {
    const liste = await api(otelli('/konaklamalar'));
    icerik.innerHTML = `
      <div class="panel-toolbar"><p>${liste.length} misafir konaklıyor. Tutarlar bugüne kadarki geceler ve ek hizmetlerle hesaplanır.</p></div>
      ${tablo(['Oda', 'Misafir', 'Oda tipi', 'Giriş', 'Planlanan çıkış', 'Toplam', 'Ödenen', 'Kalan', ''], liste.map((k) => `
        <tr>
          <td><strong>${k.oda_no}</strong></td><td>${escapeHtml(k.misafir_adi)}</td><td>${escapeHtml(k.oda_tipi)}</td>
          <td>${tarihYaz(k.gercek_giris)}</td><td>${tarihYaz(k.planlanan_cikis)}</td>
          <td>${formatTRY(k.toplam)}</td><td>${formatTRY(k.odenen)}</td><td><strong>${formatTRY(k.kalan)}</strong></td>
          <td class="actions"><button class="mini-button" data-hizmet="${k.rezervasyon_id}">Ek hizmet</button><button class="mini-button" data-checkout="${k.rezervasyon_id}">Check-out</button></td>
        </tr>`), 'Şu an konaklayan misafir yok.')}`;
    icerik.querySelectorAll('[data-hizmet]').forEach((d) => d.addEventListener('click', () => hizmetModali(Number(d.dataset.hizmet))));
    icerik.querySelectorAll('[data-checkout]').forEach((d) => d.addEventListener('click', () => checkoutModali(Number(d.dataset.checkout))));
  }

  async function hizmetModali(id) {
    try {
      const konaklama = await api(`/konaklamalar/${id}`);
      const ekHizmetler = await api(`/oteller/${konaklama.otel_id}/ek-hizmetler`);
      const modal = modalAc(`Ek hizmetler · Oda ${konaklama.oda_no}`, '');
      const ciz = (k) => {
        modal.govde.innerHTML = `
          <p class="form-note">${escapeHtml(k.misafir_adi)} · Güncel toplam: <strong>${formatTRY(k.toplam)}</strong></p>
          ${tablo(['Tarih', 'Hizmet', 'Adet', 'Tutar'], k.hizmetler.map((h) => `<tr><td>${tarihYaz(h.tarih)}</td><td>${escapeHtml(h.hizmet_adi)}</td><td>${h.adet}</td><td>${formatTRY(h.tutar)}</td></tr>`), 'Henüz ek hizmet eklenmedi.')}
          <form class="form-grid">
            <label class="form-field"><span>Hizmet</span><select name="hizmet_adi" required>${ekHizmetler.map((h) => `<option value="${escapeHtml(h.hizmet_adi)}">${escapeHtml(h.hizmet_adi)} · ${formatTRY(h.birim_fiyat)}</option>`).join('')}</select></label>
            <label class="form-field"><span>Adet</span><input type="number" name="adet" value="1" min="1" max="50" required /></label>
            <p class="form-error full" role="alert"></p>
            <button class="button button-primary full" type="submit" ${ekHizmetler.length ? '' : 'disabled'}>Hizmet ekle</button>
          </form>`;
        modal.govde.querySelector('form').addEventListener('submit', (olay) => {
          olay.preventDefault();
          formGonder(olay.target, async (veri) => {
            const guncel = await api(`/konaklamalar/${id}/hizmetler`, { method: 'POST', body: { hizmet_adi: veri.hizmet_adi, adet: Number(veri.adet) } });
            showToast('Ek hizmet eklendi.');
            ciz(guncel);
            if (aktifSekme === 'konaklayanlar') konaklayanlar().catch(hataGoster);
          });
        });
      };
      ciz(konaklama);
    } catch (hata) { showToast(hata.message, 'hata'); }
  }

  async function checkoutModali(id) {
    try {
      const k = await api(`/konaklamalar/${id}`);
      const modal = modalAc(`Check-out · Oda ${k.oda_no}`, `
        <dl class="summary-list">
          <div><dt>Misafir</dt><dd>${escapeHtml(k.misafir_adi)}</dd></div>
          <div><dt>Giriş</dt><dd>${tarihYaz(k.gercek_giris)}</dd></div>
          <div><dt>Toplam tutar</dt><dd>${formatTRY(k.toplam)}</dd></div>
          <div><dt>Önceki ödemeler</dt><dd>${formatTRY(k.odenen)}</dd></div>
          <div><dt>Ödenecek</dt><dd><strong>${formatTRY(k.kalan)}</strong></dd></div>
        </dl>
        <form class="form-grid">
          <label class="form-field"><span>Ödeme tutarı (₺)</span><input type="number" name="tutar" value="${k.kalan}" min="0" step="0.01" required /></label>
          <label class="form-field"><span>Ödeme türü</span><select name="odeme_turu"><option>Kredi Kartı</option><option>Nakit</option><option>Havale</option></select></label>
          <label class="form-field full"><span>Dekont no</span><input name="dekont_no" value="DK-${Date.now().toString().slice(-8)}" maxlength="50" ${k.kalan > 0 ? 'required' : ''} /></label>
          <p class="form-note full">Konaklama kapatma, ödeme kaydı ve oda durumu tek işlemde yapılır; bir adım başarısız olursa hiçbiri kaydedilmez.</p>
          <p class="form-error full" role="alert"></p>
          <button class="button button-primary full" type="submit">Check-out yap</button>
        </form>`);
      modal.el.querySelector('form').addEventListener('submit', (olay) => {
        olay.preventDefault();
        formGonder(olay.target, async (veri) => {
          await api(`/konaklamalar/${id}/checkout`, { method: 'POST', body: { ...veri, tutar: Number(veri.tutar) } });
          modal.kapat();
          showToast(`Check-out tamamlandı, oda ${k.oda_no} temizliğe alındı.`);
          sekmeAc(aktifSekme);
        });
      });
    } catch (hata) { showToast(hata.message, 'hata'); }
  }

  async function odalar() {
    const liste = await api(otelli('/odalar/durum'));
    const sayac = (durum) => liste.filter((o) => o.oda_durumu === durum).length;
    icerik.innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><span>Boş</span><strong>${sayac('Boş')}</strong></div>
        <div class="stat-tile"><span>Dolu</span><strong>${sayac('Dolu')}</strong></div>
        <div class="stat-tile"><span>Temizlikte</span><strong>${sayac('Temizlikte')}</strong></div>
      </div>
      <div class="room-status-grid">${liste.map((o) => `
        <article class="room-status room-${o.oda_durumu === 'Boş' ? 'bos' : o.oda_durumu === 'Dolu' ? 'dolu' : 'temizlik'}">
          <div class="room-status-head"><strong>Oda ${o.oda_no}</strong>${durumRozeti(o.oda_durumu)}</div>
          <p>${escapeHtml(o.tip_adi)} · ${o.kat ?? '-'}. kat</p>
          <p class="muted">Son temizlik: ${tarihYaz(o.son_temizlik_tarihi)}</p>
          ${o.oda_durumu === 'Temizlikte' ? `<button class="mini-button" data-temizlik="${o.oda_no}">Temizlik tamamlandı</button>` : ''}
        </article>`).join('') || '<p class="empty-state">Bu otelde kayıtlı oda yok.</p>'}</div>`;
    icerik.querySelectorAll('[data-temizlik]').forEach((d) => d.addEventListener('click', async () => {
      d.disabled = true;
      try {
        await api(otelli(`/odalar/${d.dataset.temizlik}/temizlik`), { method: 'POST' });
        showToast(`Oda ${d.dataset.temizlik} hazır.`);
        odalar().catch(hataGoster);
      } catch (hata) { d.disabled = false; showToast(hata.message, 'hata'); }
    }));
  }

  // ---------- Yönetici ----------
  function cubukGrafik(baslik, degerler, bicim) {
    const enBuyuk = Math.max(...degerler, 1);
    const genislik = 600;
    const yukseklik = 220;
    const cubuk = genislik / 12;
    const cubuklar = degerler.map((d, i) => {
      const h = Math.round((d / enBuyuk) * (yukseklik - 50));
      const x = i * cubuk + 8;
      const y = yukseklik - 24 - h;
      return `<g><rect x="${x}" y="${y}" width="${cubuk - 16}" height="${Math.max(h, 1)}" rx="4" class="chart-bar"><title>${AYLAR[i]}: ${bicim(d)}</title></rect>
        ${d > 0 ? `<text x="${x + (cubuk - 16) / 2}" y="${y - 5}" class="chart-value">${bicim(d, true)}</text>` : ''}
        <text x="${x + (cubuk - 16) / 2}" y="${yukseklik - 6}" class="chart-label">${AYLAR[i]}</text></g>`;
    }).join('');
    return `<figure class="chart-card"><figcaption>${baslik}</figcaption><svg viewBox="0 0 ${genislik} ${yukseklik}" role="img" aria-label="${baslik}">${cubuklar}</svg></figure>`;
  }

  async function rapor(secim = {}) {
    const yil = secim.yil || new Date().getFullYear();
    const ay = secim.ay || new Date().getMonth() + 1;
    const [aylik, yillik] = await Promise.all([
      api(otelli(`/raporlar/aylik?yil=${yil}&ay=${ay}`)),
      api(otelli(`/raporlar/yillik?yil=${yil}`)),
    ]);
    const kisaPara = (d, etiket) => (etiket && d >= 1000 ? `${Math.round(d / 1000)}B` : formatTRY(d));
    icerik.innerHTML = `
      <form class="panel-toolbar start" id="raporFormu">
        <label class="inline-field">Yıl <input type="number" name="yil" value="${yil}" min="2000" max="2100" /></label>
        <label class="inline-field">Ay <select name="ay">${AYLAR.map((a, i) => `<option value="${i + 1}" ${i + 1 === ay ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <button class="button button-primary" type="submit">Raporu göster</button>
      </form>
      <div class="stat-grid">
        <div class="stat-tile"><span>Doluluk oranı</span><strong>%${aylik.doluluk_orani_yuzde}</strong><small>${aylik.dolu_gece} / ${aylik.mumkun_gece} oda-gece</small></div>
        <div class="stat-tile"><span>Tahsil edilen gelir</span><strong>${formatTRY(aylik.toplam_gelir)}</strong><small>${AYLAR[ay - 1]} ${yil}</small></div>
        <div class="stat-tile"><span>Toplam oda</span><strong>${aylik.toplam_oda}</strong></div>
      </div>
      <div class="chart-grid">
        ${cubukGrafik(`${yil} aylık doluluk oranı (%)`, yillik.aylar.map((a) => Number(a.doluluk_orani_yuzde)), (d) => `%${d}`)}
        ${cubukGrafik(`${yil} aylık gelir (₺)`, yillik.aylar.map((a) => Number(a.toplam_gelir)), kisaPara)}
      </div>`;
    $('raporFormu').addEventListener('submit', (olay) => {
      olay.preventDefault();
      const veri = formVerisi(olay.target);
      sekmeAc('rapor', { yil: Number(veri.yil), ay: Number(veri.ay) });
    });
  }

  async function sezonlar() {
    const [liste, tipler] = await Promise.all([
      api(`/sezon-fiyatlari?otel_id=${seciliOtelId}`),
      api(`/oteller/${seciliOtelId}/oda-tipleri`),
    ]);
    icerik.innerHTML = `
      <div class="panel-toolbar"><p>Sezon dışındaki geceler oda tipinin temel fiyatıyla hesaplanır. Bitiş tarihi sezona dahil değildir.</p><button class="button button-primary" id="yeniSezon">Yeni sezon</button></div>
      ${tablo(['Oda tipi', 'Başlangıç', 'Bitiş', 'Gecelik fiyat', ''], liste.map((s) => `
        <tr><td>${escapeHtml(s.tip_adi)}</td><td>${tarihYaz(s.baslangic_tarihi)}</td><td>${tarihYaz(s.bitis_tarihi)}</td><td>${formatTRY(s.fiyat)}</td>
          <td class="actions"><button class="mini-button" data-sezon-duzenle="${s.sezon_id}">Düzenle</button><button class="mini-button danger" data-sezon-sil="${s.sezon_id}">Sil</button></td></tr>`), 'Bu otel için tanımlı sezon yok.')}
      <h2 class="panel-subtitle">Temel fiyatlar</h2>
      ${tablo(['Oda tipi', 'Kapasite', 'Oda sayısı', 'Temel fiyat'], tipler.map((t) => `<tr><td>${escapeHtml(t.tip_adi)}</td><td>${t.kapasite} kişi</td><td>${t.oda_sayisi}</td><td>${formatTRY(t.temel_fiyat)}</td></tr>`), 'Oda tipi yok.')}`;

    $('yeniSezon').addEventListener('click', () => sezonModali(null, tipler));
    icerik.querySelectorAll('[data-sezon-duzenle]').forEach((d) => d.addEventListener('click', () => {
      sezonModali(liste.find((s) => s.sezon_id === Number(d.dataset.sezonDuzenle)), tipler);
    }));
    icerik.querySelectorAll('[data-sezon-sil]').forEach((d) => d.addEventListener('click', async () => {
      if (!window.confirm('Bu sezon fiyatı silinsin mi?')) return;
      try {
        await api(`/sezon-fiyatlari/${d.dataset.sezonSil}`, { method: 'DELETE' });
        showToast('Sezon fiyatı silindi.');
        sezonlar().catch(hataGoster);
      } catch (hata) { showToast(hata.message, 'hata'); }
    }));
  }

  function sezonModali(sezon, tipler) {
    const modal = modalAc(sezon ? 'Sezon fiyatını düzenle' : 'Yeni sezon fiyatı', `
      <form class="form-grid">
        <label class="form-field full"><span>Oda tipi</span><select name="tip_adi" ${sezon ? 'disabled' : 'required'}>${tipler.map((t) => `<option ${sezon?.tip_adi === t.tip_adi ? 'selected' : ''}>${escapeHtml(t.tip_adi)}</option>`).join('')}</select></label>
        <label class="form-field"><span>Başlangıç</span><input type="date" name="baslangic_tarihi" value="${sezon?.baslangic_tarihi || ''}" required /></label>
        <label class="form-field"><span>Bitiş (hariç)</span><input type="date" name="bitis_tarihi" value="${sezon?.bitis_tarihi || ''}" required /></label>
        <label class="form-field full"><span>Gecelik fiyat (₺)</span><input type="number" name="fiyat" value="${sezon?.fiyat ?? ''}" min="0" step="0.01" required /></label>
        <p class="form-error full" role="alert"></p>
        <button class="button button-primary full" type="submit">Kaydet</button>
      </form>`);
    modal.el.querySelector('form').addEventListener('submit', (olay) => {
      olay.preventDefault();
      formGonder(olay.target, async (veri) => {
        const govde = { ...veri, fiyat: Number(veri.fiyat), otel_id: seciliOtelId };
        if (sezon) await api(`/sezon-fiyatlari/${sezon.sezon_id}`, { method: 'PUT', body: govde });
        else await api('/sezon-fiyatlari', { method: 'POST', body: govde });
        modal.kapat();
        showToast('Sezon fiyatı kaydedildi.');
        sezonlar().catch(hataGoster);
      });
    });
  }

  // ---------- Otel yönetimi ----------
  // Seçici pasif otelleri de listeler; yönetici pasif bir otelin kayıtlarını görmeye devam edebilir.
  async function otelSeciciniDoldur() {
    try {
      const liste = await api('/yonetim/oteller');
      $('otelPicker').innerHTML = liste.map((o) => `<option value="${o.otel_id}" ${o.otel_id === seciliOtelId ? 'selected' : ''}>${escapeHtml(o.otel_adi)}${o.aktif ? '' : ' (pasif)'}</option>`).join('');
    } catch (hata) { showToast(hata.message, 'hata'); }
  }

  // Ekleme ve düzenleme pencerelerinin ortak akışı: gönder, kapat, bildir, ekranı yenile.
  function yonetimFormu(baslik, alanlar, gonder, sonra) {
    const modal = modalAc(baslik, `<form class="form-grid">${alanlar}<p class="form-error full" role="alert"></p><button class="button button-primary full" type="submit">Kaydet</button></form>`);
    modal.el.querySelector('form').addEventListener('submit', (olay) => {
      olay.preventDefault();
      formGonder(olay.target, async (veri) => {
        const sonuc = await gonder(veri);
        modal.kapat();
        showToast('Kaydedildi.');
        await sonra(sonuc);
      });
    });
  }

  const otelAlanlari = (o = {}) => `
    <label class="form-field full"><span>Otel adı</span><input name="otel_adi" value="${escapeHtml(o.otel_adi || '')}" required maxlength="100" /></label>
    <label class="form-field full"><span>Şehir · semt / adres</span><input name="adres" value="${escapeHtml(o.adres || '')}" maxlength="255" placeholder="Örn. Nevşehir · Göreme" /></label>
    <label class="form-field"><span>Telefon</span><input name="telefon" type="tel" value="${escapeHtml(o.telefon || '')}" maxlength="20" /></label>
    <label class="form-field"><span>E-posta</span><input name="email" type="email" value="${escapeHtml(o.email || '')}" maxlength="100" /></label>
    <label class="form-field full"><span>Kısa açıklama (sitede görünür)</span><input name="manzara" value="${escapeHtml(o.manzara || '')}" maxlength="150" /></label>
    ${o.otel_id ? `<label class="check-option full"><input type="checkbox" name="aktif" ${o.aktif ? 'checked' : ''} /> Sitede yayında (rezervasyon alabilir)</label>` : ''}`;

  async function otelYonetimi(secim = {}) {
    if (secim.otelId) return otelDetayi(secim.otelId);
    const liste = await api('/yonetim/oteller');
    icerik.innerHTML = `
      <div class="panel-toolbar"><p>${liste.length} otel. Pasif oteller sitede listelenmez ve yeni rezervasyon alamaz; mevcut kayıtları korunur.</p><button class="button button-primary" id="yeniOtel">Yeni otel</button></div>
      ${tablo(['No', 'Otel', 'Adres', 'Oda tipi', 'Oda', 'Durum', ''], liste.map((o) => `
        <tr><td>${o.otel_id}</td><td><strong>${escapeHtml(o.otel_adi)}</strong></td><td>${escapeHtml(o.adres || '—')}</td>
          <td>${o.oda_tipi_sayisi}</td><td>${o.oda_sayisi}</td><td>${durumRozeti(o.aktif ? 'Yayında' : 'Pasif')}</td>
          <td class="actions"><button class="mini-button" data-otel-yonet="${o.otel_id}">Yönet</button></td></tr>`), 'Henüz otel yok.')}`;
    $('yeniOtel').addEventListener('click', () => yonetimFormu('Yeni otel', otelAlanlari(),
      (veri) => api('/yonetim/oteller', { method: 'POST', body: veri }),
      async (yeni) => {
        await otelSeciciniDoldur();
        showToast('Otel eklendi. Rezervasyon alabilmesi için oda tipi ve oda ekleyin.');
        sekmeAc('oteller', { otelId: yeni.otel_id });
      }));
    icerik.querySelectorAll('[data-otel-yonet]').forEach((d) => d.addEventListener('click', () => sekmeAc('oteller', { otelId: Number(d.dataset.otelYonet) })));
  }

  async function otelDetayi(otelId) {
    const o = await api(`/yonetim/oteller/${otelId}`);
    const yol = `/yonetim/oteller/${otelId}`;
    // Yönetilen otel üstteki seçicide de seçilir; böylece Sezon fiyatları gibi sekmeler aynı oteli gösterir.
    seciliOtelId = o.otel_id;
    $('otelPicker').value = String(o.otel_id);
    const yenile = () => otelDetayi(otelId).catch(hataGoster);
    let uyari = '';
    if (!o.oda_tipleri.length) uyari = 'Bu otelin henüz oda tipi yok. Önce bir oda tipi (kapasite ve fiyat), ardından o tipte oda ekleyin.';
    else if (!o.odalar.length) uyari = 'Oda tipleri hazır ama henüz oda eklenmedi; oda eklenene kadar otel rezervasyon alamaz.';

    icerik.innerHTML = `
      <div class="panel-toolbar"><button class="mini-button" id="otelListesi">← Tüm oteller</button><button class="button button-primary" id="otelDuzenle">Otel bilgilerini düzenle</button></div>
      <div class="otel-ozet">
        <h2>${escapeHtml(o.otel_adi)} ${durumRozeti(o.aktif ? 'Yayında' : 'Pasif')}</h2>
        <p>${[o.adres, o.telefon, o.email].filter(Boolean).map(escapeHtml).join(' · ') || 'İletişim bilgisi girilmemiş.'}</p>
        ${o.manzara ? `<p class="muted">${escapeHtml(o.manzara)}</p>` : ''}
      </div>
      ${uyari ? `<p class="notice">${uyari}</p>` : ''}

      <div class="section-row"><h2 class="panel-subtitle">Oda tipleri</h2><button class="mini-button" id="odaTipiEkle">+ Oda tipi ekle</button></div>
      ${tablo(['Oda tipi', 'Kapasite', 'Temel fiyat', 'Oda sayısı', 'Açıklama', ''], o.oda_tipleri.map((t) => `
        <tr><td><strong>${escapeHtml(t.tip_adi)}</strong></td><td>${t.kapasite} kişi</td><td>${formatTRY(t.temel_fiyat)}</td><td>${t.oda_sayisi}</td><td>${escapeHtml(t.aciklama || '—')}</td>
          <td class="actions"><button class="mini-button" data-tip="${escapeHtml(t.tip_adi)}">Düzenle</button><button class="mini-button danger" data-sil="oda-tipleri/${encodeURIComponent(t.tip_adi)}" data-sil-ad="${escapeHtml(t.tip_adi)} oda tipi">Sil</button></td></tr>`), 'Henüz oda tipi yok.')}
      <p class="form-note">Temel fiyat sezon dışı geceler için geçerlidir; belirli dönemler için "Sezon fiyatları" sekmesini kullanın. Fiyat değişikliği devam eden konaklamaların toplamına da yansır.</p>

      <div class="section-row"><h2 class="panel-subtitle">Odalar</h2><button class="mini-button" id="odaEkle" ${o.oda_tipleri.length ? '' : 'disabled'}>+ Oda ekle</button></div>
      ${tablo(['Oda no', 'Oda tipi', 'Kat', 'Durum', ''], o.odalar.map((od) => `
        <tr><td><strong>${od.oda_no}</strong></td><td>${escapeHtml(od.tip_adi)}</td><td>${od.kat ?? '—'}</td><td>${durumRozeti(od.durum)}</td>
          <td class="actions"><button class="mini-button" data-oda="${od.oda_no}">Kat değiştir</button><button class="mini-button danger" data-sil="odalar/${od.oda_no}" data-sil-ad="Oda ${od.oda_no}">Sil</button></td></tr>`), 'Henüz oda yok.')}

      <div class="section-row"><h2 class="panel-subtitle">Ek hizmetler</h2><button class="mini-button" id="hizmetEkle">+ Hizmet ekle</button></div>
      ${tablo(['Hizmet', 'Birim fiyat', ''], o.ek_hizmetler.map((h) => `
        <tr><td>${escapeHtml(h.hizmet_adi)}</td><td>${formatTRY(h.birim_fiyat)}</td>
          <td class="actions"><button class="mini-button" data-hizmet-adi="${escapeHtml(h.hizmet_adi)}">Fiyat değiştir</button><button class="mini-button danger" data-sil="ek-hizmetler/${encodeURIComponent(h.hizmet_adi)}" data-sil-ad="${escapeHtml(h.hizmet_adi)} hizmeti">Sil</button></td></tr>`), 'Henüz ek hizmet yok.')}

      <div class="section-row"><h2 class="panel-subtitle">Personel</h2><button class="mini-button" id="personelEkle">+ Personel ekle</button></div>
      ${tablo(['Ad soyad', 'Görev', 'İşe giriş', 'Giriş hesabı', ''], o.personeller.map((p) => `
        <tr><td><strong>${escapeHtml(`${p.ad || ''} ${p.soyad || ''}`)}</strong></td><td>${escapeHtml(p.gorev || '—')}</td><td>${tarihYaz(p.ise_giris)}</td>
          <td>${p.kullanici_adi ? `${escapeHtml(p.kullanici_adi)} <span class="badge ${p.rol === 'yonetici' ? 'badge-warn' : 'badge-ok'}">${ROL_ETIKETLERI[p.rol] || escapeHtml(p.rol)}</span>` : '<span class="muted-text">Yok</span>'}</td>
          <td class="actions"><button class="mini-button" data-personel="${p.personel_id}">Düzenle</button><button class="mini-button" data-personel-hesap="${p.personel_id}">${p.kullanici_adi ? 'Hesap ayarları' : 'Hesap oluştur'}</button>${p.kullanici_adi ? `<button class="mini-button danger" data-hesap-kaldir="${p.personel_id}">Hesabı kaldır</button>` : ''}<button class="mini-button danger" data-sil="personel/${p.personel_id}" data-sil-ad="${escapeHtml(`${p.ad} ${p.soyad}`)} (personel)">Sil</button></td></tr>`), 'Bu otelde kayıtlı personel yok.')}
      <p class="form-note">Kat görevlisi gibi sisteme girmeyecek personel için hesap oluşturmanız gerekmez. Resepsiyon yalnızca kendi otelini, yönetici tüm otelleri görür.</p>`;

    $('otelListesi').addEventListener('click', () => sekmeAc('oteller'));
    $('otelDuzenle').addEventListener('click', () => yonetimFormu('Otel bilgileri', otelAlanlari(o),
      (veri) => api(yol, { method: 'PUT', body: { ...veri, aktif: veri.aktif === 'on' } }),
      async () => { await otelSeciciniDoldur(); yenile(); }));

    const tipAlanlari = (t = {}) => `
      <label class="form-field full"><span>Oda tipi adı</span><input name="tip_adi" value="${escapeHtml(t.tip_adi || '')}" maxlength="50" ${t.tip_adi ? 'disabled' : 'required'} placeholder="Örn. Standart" /></label>
      <label class="form-field"><span>Kapasite (kişi)</span><input name="kapasite" type="number" min="1" max="20" value="${t.kapasite ?? 2}" required /></label>
      <label class="form-field"><span>Temel gecelik fiyat (₺)</span><input name="temel_fiyat" type="number" min="0" step="0.01" value="${t.temel_fiyat ?? ''}" required /></label>
      <label class="form-field full"><span>Açıklama</span><input name="aciklama" value="${escapeHtml(t.aciklama || '')}" maxlength="50" /></label>
      ${t.tip_adi ? '<p class="form-note full">Oda tipi adı rezervasyonlarda kullanıldığı için değiştirilemez.</p>' : ''}`;
    $('odaTipiEkle').addEventListener('click', () => yonetimFormu('Yeni oda tipi', tipAlanlari(),
      (veri) => api(`${yol}/oda-tipleri`, { method: 'POST', body: { ...veri, kapasite: Number(veri.kapasite), temel_fiyat: Number(veri.temel_fiyat) } }), yenile));
    icerik.querySelectorAll('[data-tip]').forEach((d) => d.addEventListener('click', () => {
      const tip = o.oda_tipleri.find((t) => t.tip_adi === d.dataset.tip);
      yonetimFormu(`Oda tipi · ${tip.tip_adi}`, tipAlanlari(tip),
        (veri) => api(`${yol}/oda-tipleri/${encodeURIComponent(tip.tip_adi)}`, { method: 'PUT', body: { ...veri, kapasite: Number(veri.kapasite), temel_fiyat: Number(veri.temel_fiyat) } }), yenile);
    }));

    $('odaEkle').addEventListener('click', () => {
      const sonNo = Math.max(100, ...o.odalar.map((od) => od.oda_no));
      yonetimFormu('Yeni oda', `
        <label class="form-field"><span>Oda no</span><input name="oda_no" type="number" min="1" value="${sonNo + 1}" required /></label>
        <label class="form-field"><span>Kat</span><input name="kat" type="number" min="-5" max="200" value="${Math.floor((sonNo + 1) / 100)}" /></label>
        <label class="form-field full"><span>Oda tipi</span><select name="tip_adi" required>${o.oda_tipleri.map((t) => `<option>${escapeHtml(t.tip_adi)}</option>`).join('')}</select></label>`,
      (veri) => api(`${yol}/odalar`, { method: 'POST', body: { ...veri, oda_no: Number(veri.oda_no) } }), yenile);
    });
    icerik.querySelectorAll('[data-oda]').forEach((d) => d.addEventListener('click', () => {
      const oda = o.odalar.find((od) => od.oda_no === Number(d.dataset.oda));
      yonetimFormu(`Oda ${oda.oda_no}`, `
        <label class="form-field full"><span>Kat</span><input name="kat" type="number" min="-5" max="200" value="${oda.kat ?? ''}" /></label>
        <p class="form-note full">Odanın tipi, mevcut rezervasyonların kapasite hesabını bozmamak için değiştirilemez.</p>`,
      (veri) => api(`${yol}/odalar/${oda.oda_no}`, { method: 'PUT', body: veri }), yenile);
    }));

    $('hizmetEkle').addEventListener('click', () => yonetimFormu('Yeni ek hizmet', `
      <label class="form-field"><span>Hizmet adı</span><input name="hizmet_adi" maxlength="50" required placeholder="Örn. Kahvaltı" /></label>
      <label class="form-field"><span>Birim fiyat (₺)</span><input name="birim_fiyat" type="number" min="0" step="0.01" required /></label>`,
    (veri) => api(`${yol}/ek-hizmetler`, { method: 'POST', body: { ...veri, birim_fiyat: Number(veri.birim_fiyat) } }), yenile));
    icerik.querySelectorAll('[data-hizmet-adi]').forEach((d) => d.addEventListener('click', () => {
      const hizmet = o.ek_hizmetler.find((h) => h.hizmet_adi === d.dataset.hizmetAdi);
      yonetimFormu(`Ek hizmet · ${hizmet.hizmet_adi}`, `
        <label class="form-field full"><span>Birim fiyat (₺)</span><input name="birim_fiyat" type="number" min="0" step="0.01" value="${hizmet.birim_fiyat}" required /></label>
        <p class="form-note full">Yeni fiyat, devam eden konaklamalardaki bu hizmetlerin toplamına da yansır.</p>`,
      (veri) => api(`${yol}/ek-hizmetler/${encodeURIComponent(hizmet.hizmet_adi)}`, { method: 'PUT', body: { birim_fiyat: Number(veri.birim_fiyat) } }), yenile);
    }));

    const personelAlanlari = (p = {}) => `
      <label class="form-field"><span>Ad</span><input name="ad" value="${escapeHtml(p.ad || '')}" maxlength="50" required /></label>
      <label class="form-field"><span>Soyad</span><input name="soyad" value="${escapeHtml(p.soyad || '')}" maxlength="50" required /></label>
      <label class="form-field"><span>Görev</span><input name="gorev" value="${escapeHtml(p.gorev || '')}" maxlength="50" list="gorevListesi" required placeholder="Örn. Resepsiyon" />
        <datalist id="gorevListesi"><option>Resepsiyon</option><option>Kat Görevlisi</option><option>Otel Müdürü</option><option>Teknik Servis</option></datalist></label>
      <label class="form-field"><span>İşe giriş tarihi</span><input name="ise_giris" type="date" value="${p.ise_giris || gunStr(0)}" /></label>`;
    const hesapAlanlari = (p = {}, zorunlu = false) => `
      <label class="form-field"><span>Kullanıcı adı</span><input name="kullanici_adi" value="${escapeHtml(p.kullanici_adi || '')}" maxlength="50" autocomplete="off" ${zorunlu ? 'required' : ''} /></label>
      <label class="form-field"><span>Rol</span><select name="rol"><option value="resepsiyon" ${p.rol !== 'yonetici' ? 'selected' : ''}>Resepsiyon (sadece bu otel)</option><option value="yonetici" ${p.rol === 'yonetici' ? 'selected' : ''}>Yönetici (tüm oteller)</option></select></label>
      <label class="form-field full"><span>${p.kullanici_adi ? 'Yeni şifre (boş bırakılırsa değişmez)' : 'Şifre (en az 6 karakter)'}</span><input name="sifre" type="password" minlength="6" autocomplete="new-password" ${zorunlu ? 'required' : ''} /></label>`;

    $('personelEkle').addEventListener('click', () => yonetimFormu('Yeni personel', `
      ${personelAlanlari()}
      <p class="form-note full"><strong>Giriş hesabı (isteğe bağlı):</strong> Personel panele girecekse kullanıcı adı ve şifre belirleyin; boş bırakırsanız sadece personel kaydı oluşturulur.</p>
      ${hesapAlanlari()}`,
    (veri) => api(`${yol}/personel`, { method: 'POST', body: veri }), yenile));

    icerik.querySelectorAll('[data-personel]').forEach((d) => d.addEventListener('click', () => {
      const p = o.personeller.find((x) => x.personel_id === Number(d.dataset.personel));
      yonetimFormu(`Personel · ${p.ad} ${p.soyad}`, `${personelAlanlari(p)}
        <p class="form-note full">Personelin oteli değiştirilemez; geçmiş check-in ve temizlik kayıtları bu otele bağlıdır. Başka otele geçen biri için o otelde yeni kayıt açın.</p>`,
      (veri) => api(`${yol}/personel/${p.personel_id}`, { method: 'PUT', body: veri }), yenile);
    }));

    icerik.querySelectorAll('[data-personel-hesap]').forEach((d) => d.addEventListener('click', () => {
      const p = o.personeller.find((x) => x.personel_id === Number(d.dataset.personelHesap));
      yonetimFormu(`Giriş hesabı · ${p.ad} ${p.soyad}`, hesapAlanlari(p, !p.kullanici_adi),
        (veri) => api(`${yol}/personel/${p.personel_id}/hesap`, { method: 'PUT', body: veri }), yenile);
    }));

    // Geçmişi olan kayıtlarda sunucu silmeye izin vermez ve nedenini bildirir.
    icerik.querySelectorAll('[data-sil]').forEach((d) => d.addEventListener('click', async () => {
      if (!window.confirm(`${d.dataset.silAd} kalıcı olarak silinsin mi?`)) return;
      try {
        await api(`${yol}/${d.dataset.sil}`, { method: 'DELETE' });
        showToast(`${d.dataset.silAd} silindi.`);
        yenile();
      } catch (hata) { showToast(hata.message, 'hata'); }
    }));

    icerik.querySelectorAll('[data-hesap-kaldir]').forEach((d) => d.addEventListener('click', async () => {
      const p = o.personeller.find((x) => x.personel_id === Number(d.dataset.hesapKaldir));
      if (!window.confirm(`${p.ad} ${p.soyad} artık panele giriş yapamayacak. Personel kaydı korunur. Devam edilsin mi?`)) return;
      try {
        await api(`${yol}/personel/${p.personel_id}/hesap`, { method: 'DELETE' });
        showToast('Giriş hesabı kaldırıldı.');
        yenile();
      } catch (hata) { showToast(hata.message, 'hata'); }
    }));
    return undefined;
  }

  async function loglar() {
    const liste = await api(otelli('/loglar'));
    icerik.innerHTML = `
      <div class="panel-toolbar"><p>Rezervasyon ve ödeme tablolarındaki değişiklikler trigger'lar tarafından otomatik kaydedilir (son 100 kayıt).</p></div>
      ${tablo(['No', 'Tarih', 'Tablo', 'İşlem'], liste.map((l) => `<tr><td>${l.islem_id}</td><td>${tarihSaatYaz(l.islem_tarihi)}</td><td>${escapeHtml(l.tablo_adi)}</td><td><span class="badge badge-muted">${escapeHtml(l.islem)}</span></td></tr>`), 'Henüz kayıt yok.')}`;
  }

  // ---------- Sekme yönetimi ----------
  const GORUNUMLER = { rezervasyonlarim, bugun, rezervasyonlar, konaklayanlar, odalar, rapor, sezonlar, oteller: otelYonetimi, loglar };

  async function sekmeAc(ad, secenek) {
    aktifSekme = ad;
    document.querySelectorAll('.panel-tab').forEach((t) => {
      const aktif = t.dataset.sekme === ad;
      t.classList.toggle('active', aktif);
      t.setAttribute('aria-selected', String(aktif));
    });
    yukleniyor();
    try {
      await GORUNUMLER[ad](secenek);
    } catch (hata) {
      hataGoster(hata);
    }
  }

  async function baslat() {
    // Ad soyad ve otel gibi bilgiler veritabanında değişmiş olabilir; giriş sırasında kaydedilen kopya sunucudan tazelenir.
    try {
      Object.assign(kullanici, await api('/auth/ben'));
      oturum.kaydet({ ...aktifOturum, kullanici });
    } catch (hata) {
      if (!oturum.al()) { window.location.replace('index.html?giris=1'); return; }
    }
    const sekmeler = SEKMELER[kullanici.rol] || [];
    $('panelRol').textContent = ROL_ADLARI[kullanici.rol] || 'Panel';
    $('panelBaslik').textContent = `Merhaba, ${kullanici.ad_soyad}`;
    $('kullaniciBilgi').textContent = kullanici.otel_adi ? `${kullanici.ad_soyad} · ${kullanici.otel_adi}` : kullanici.ad_soyad;
    $('panelTabs').innerHTML = sekmeler.map(([ad, etiket]) => `<button class="panel-tab" role="tab" data-sekme="${ad}">${etiket}</button>`).join('');
    $('panelTabs').querySelectorAll('.panel-tab').forEach((t) => t.addEventListener('click', () => sekmeAc(t.dataset.sekme)));

    if (kullanici.rol === 'yonetici') {
      await otelSeciciniDoldur();
      $('otelPickerWrap').hidden = false;
      $('otelPicker').addEventListener('change', (olay) => {
        seciliOtelId = Number(olay.target.value);
        if (aktifSekme !== 'oteller') sekmeAc(aktifSekme);
      });
    }
    if (sekmeler.length) sekmeAc(sekmeler[0][0]);
  }

  $('cikisButton').addEventListener('click', () => {
    oturum.sil();
    window.location.href = 'index.html';
  });

  baslat();
})();
