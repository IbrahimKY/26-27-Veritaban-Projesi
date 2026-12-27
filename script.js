(() => {
  const RESIMLER = [
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=85',
    'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=900&q=85',
    'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=900&q=85',
    'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=900&q=85',
    'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=900&q=85',
  ];
  // Kurlar yalnızca gösterim içindir; rezervasyon ve ödemeler TL üzerinden yapılır.
  const KURLAR = { TRY: 1, USD: 0.031, EUR: 0.029 };

  let oteller = [];
  let sezonlar = [];
  let sonArama = null;
  const odaTipiOnbellek = new Map();

  const $ = (id) => document.getElementById(id);
  const otelResmi = (otel) => RESIMLER[(otel.otel_id - 1) % RESIMLER.length];

  // ---------- Oturum düğmesi ----------
  function oturumDugmesiniGuncelle() {
    const aktif = oturum.al();
    const etiket = aktif ? 'Panelim' : 'Giriş Yap';
    $('loginLabel').textContent = etiket;
    $('mobileLogin').textContent = etiket;
  }

  function oturumDugmesineTikla(olay) {
    olay.preventDefault();
    if (oturum.al()) { window.location.href = 'panel.html'; return; }
    girisModali({
      basarili: (veri) => {
        oturumDugmesiniGuncelle();
        if (veri.kullanici.rol !== 'misafir') window.location.href = 'panel.html';
        else if (sonArama) musaitlikAra();
      },
    });
  }
  $('loginButton').addEventListener('click', oturumDugmesineTikla);
  $('mobileLogin').addEventListener('click', oturumDugmesineTikla);
  oturumDugmesiniGuncelle();
  if (new URLSearchParams(window.location.search).get('giris') === '1' && !oturum.al()) {
    girisModali({ basarili: () => { window.location.href = 'panel.html'; } });
  }

  // ---------- Mobil menü ----------
  const menuButton = $('mobileMenuButton');
  const mobileNav = $('mobileNav');
  menuButton.addEventListener('click', () => {
    const acik = mobileNav.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(acik));
    menuButton.setAttribute('aria-label', acik ? 'Menüyü kapat' : 'Menüyü aç');
  });
  mobileNav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
    mobileNav.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
  }));

  // ---------- Para birimi ----------
  const currencySelect = $('currencySelect');
  function fiyatlariGuncelle() {
    const birim = currencySelect.value;
    document.querySelectorAll('.price[data-try]').forEach((el) => {
      el.textContent = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: birim, maximumFractionDigits: 0 })
        .format(Number(el.dataset.try) * KURLAR[birim]);
    });
  }
  currencySelect.addEventListener('change', () => {
    fiyatlariGuncelle();
    if (currencySelect.value !== 'TRY') showToast('Fiyatlar örnek kurla gösteriliyor; ödeme TL üzerinden alınır.');
  });
  const fiyatHtml = (tl) => `<strong class="price" data-try="${Number(tl) || 0}">${formatTRY(tl)}</strong>`;

  // ---------- Carousel ----------
  const viewport = $('hotelViewport');
  const track = $('hotelTrack');
  const prevButton = document.querySelector('.carousel-prev');
  const nextButton = document.querySelector('.carousel-next');
  const dotsHost = $('hotelDots');
  const adim = () => Math.max(240, viewport.clientWidth * 0.88);
  const sayfaSayisi = () => Math.max(1, Math.ceil((viewport.scrollWidth - viewport.clientWidth) / adim()) + 1);

  function carouselGuncelle() {
    const maxKaydirma = viewport.scrollWidth - viewport.clientWidth - 1;
    prevButton.disabled = viewport.scrollLeft <= 2;
    nextButton.disabled = viewport.scrollLeft >= maxKaydirma;
    const noktalar = [...dotsHost.children];
    const aktif = Math.min(Math.round(viewport.scrollLeft / adim()), noktalar.length - 1);
    noktalar.forEach((nokta, i) => {
      nokta.classList.toggle('active', i === aktif);
      nokta.setAttribute('aria-current', i === aktif ? 'true' : 'false');
    });
  }

  function noktalariCiz() {
    dotsHost.innerHTML = '';
    for (let i = 0; i < sayfaSayisi(); i += 1) {
      const nokta = document.createElement('button');
      nokta.type = 'button';
      nokta.className = 'carousel-dot';
      nokta.setAttribute('aria-label', `${i + 1}. otel grubu`);
      nokta.addEventListener('click', () => viewport.scrollTo({ left: i * adim(), behavior: 'smooth' }));
      dotsHost.append(nokta);
    }
    carouselGuncelle();
  }

  prevButton.addEventListener('click', () => viewport.scrollBy({ left: -adim(), behavior: 'smooth' }));
  nextButton.addEventListener('click', () => viewport.scrollBy({ left: adim(), behavior: 'smooth' }));
  viewport.addEventListener('scroll', carouselGuncelle, { passive: true });
  viewport.addEventListener('keydown', (olay) => {
    if (olay.key === 'ArrowRight') { olay.preventDefault(); viewport.scrollBy({ left: adim(), behavior: 'smooth' }); }
    if (olay.key === 'ArrowLeft') { olay.preventDefault(); viewport.scrollBy({ left: -adim(), behavior: 'smooth' }); }
  });
  if ('ResizeObserver' in window) new ResizeObserver(noktalariCiz).observe(viewport);
  else window.addEventListener('resize', noktalariCiz);

  // ---------- Otel kartları ----------
  const hizmetEtiketleri = (otel, adet = 4) => (otel.hizmetler.length ? otel.hizmetler : ['Konforlu konaklama'])
    .slice(0, adet).map((h) => `<span>✦ ${escapeHtml(h)}</span>`).join('');

  function otelKartlariniCiz() {
    if (!oteller.length) {
      track.innerHTML = '<p class="loading-text">Henüz listelenecek otel yok.</p>';
      noktalariCiz();
      return;
    }
    track.innerHTML = oteller.map((otel, i) => `
      <article class="hotel-card">
        <div class="hotel-image-wrap">
          <img src="${otelResmi(otel)}" alt="${escapeHtml(otel.otel_adi)}" loading="lazy" />
          ${i === 0 ? '<span class="featured-badge">✦ Öne çıkan</span>' : ''}
        </div>
        <div class="hotel-card-body">
          <div class="hotel-title-row"><h3>${escapeHtml(otel.otel_adi)}</h3></div>
          <p class="hotel-location"><span>⌖</span> ${escapeHtml(otel.adres || 'Türkiye')}</p>
          <div class="amenities">${hizmetEtiketleri(otel, 3)}</div>
          <div class="hotel-card-bottom">
            <div>${fiyatHtml(otel.min_fiyat)}<small>Gecelik başlangıç fiyatı</small></div>
            <button type="button" class="button button-soft" data-rezervasyon="${otel.otel_id}">Rezervasyon yap <span>→</span></button>
          </div>
        </div>
      </article>`).join('');
    noktalariCiz();
  }

  // ---------- Otel listesi ve filtreler ----------
  const filterSearch = $('filterSearch');
  const priceRange = $('priceRange');
  const priceOutput = $('priceOutput');
  const sortSelect = $('sortSelect');
  const resultList = $('resultList');

  function hizmetFiltreleriniCiz() {
    const tumHizmetler = [...new Set(oteller.flatMap((o) => o.hizmetler))].sort((a, b) => a.localeCompare(b, 'tr'));
    $('amenityFilters').innerHTML = '<span class="filter-label">Ek hizmetler</span>' + tumHizmetler.map((h) =>
      `<label class="check-option"><input type="checkbox" name="amenityFilter" value="${escapeHtml(h)}" /> ${escapeHtml(h)}</label>`).join('');
    $('amenityFilters').querySelectorAll('input').forEach((input) => input.addEventListener('change', filtreleriUygula));
  }

  function fiyatAraliginiAyarla() {
    const enYuksek = Math.max(1000, ...oteller.map((o) => o.min_fiyat || 0));
    priceRange.max = String(Math.ceil(enYuksek / 500) * 500);
    priceRange.value = priceRange.max;
    priceOutput.textContent = formatTRY(priceRange.value);
  }

  function filtreleriUygula() {
    const arama = filterSearch.value.trim().toLocaleLowerCase('tr-TR');
    const enFazla = Number(priceRange.value);
    const secilenHizmetler = [...document.querySelectorAll('input[name="amenityFilter"]:checked')].map((i) => i.value);

    const sonuc = oteller.filter((otel) => `${otel.otel_adi} ${otel.adres}`.toLocaleLowerCase('tr-TR').includes(arama)
      && (otel.min_fiyat || 0) <= enFazla
      && secilenHizmetler.every((h) => otel.hizmetler.includes(h)));
    if (sortSelect.value === 'price-asc') sonuc.sort((a, b) => a.min_fiyat - b.min_fiyat);
    if (sortSelect.value === 'price-desc') sonuc.sort((a, b) => b.min_fiyat - a.min_fiyat);

    resultList.innerHTML = sonuc.map((otel) => `
      <article class="result-card">
        <img src="${otelResmi(otel)}" alt="${escapeHtml(otel.otel_adi)}" loading="lazy" />
        <div class="result-info">
          <div class="result-title-line"><h3>${escapeHtml(otel.otel_adi)}</h3><span class="capacity-tag">En fazla ${otel.max_kapasite || '-'} kişi</span></div>
          <p class="hotel-location">⌖ ${escapeHtml(otel.adres || 'Türkiye')}</p>
          <p class="result-description">${escapeHtml(otel.manzara || 'Konforlu bir konaklama deneyimi.')}</p>
          <div class="amenities">${hizmetEtiketleri(otel)}</div>
        </div>
        <div class="result-price">${fiyatHtml(otel.min_fiyat)}<small>Gecelik başlangıç</small>
          <button type="button" class="button button-primary" data-rezervasyon="${otel.otel_id}">Rezervasyon yap <span>→</span></button>
        </div>
      </article>`).join('');
    $('emptyState').hidden = sonuc.length !== 0;
    $('resultsCount').textContent = `${sonuc.length} otel listeleniyor.`;
    fiyatlariGuncelle();
  }

  filterSearch.addEventListener('input', filtreleriUygula);
  sortSelect.addEventListener('change', filtreleriUygula);
  priceRange.addEventListener('input', () => {
    priceOutput.textContent = formatTRY(priceRange.value);
    filtreleriUygula();
  });
  $('clearFilters').addEventListener('click', () => {
    filterSearch.value = '';
    priceRange.value = priceRange.max;
    priceOutput.textContent = formatTRY(priceRange.value);
    document.querySelectorAll('input[name="amenityFilter"]').forEach((i) => { i.checked = false; });
    sortSelect.value = 'recommended';
    filtreleriUygula();
  });

  // Kartlardaki "Rezervasyon yap" düğmesi oteli arama formunda seçer.
  document.addEventListener('click', (olay) => {
    const dugme = olay.target.closest('[data-rezervasyon]');
    if (!dugme) return;
    $('otelSelect').value = dugme.dataset.rezervasyon;
    $('arama').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $('checkinInput').focus({ preventScroll: true }), 400);
  });

  // ---------- Sezon fiyatları ----------
  async function odaTipleriniGetir(otelId) {
    if (!odaTipiOnbellek.has(otelId)) odaTipiOnbellek.set(otelId, await api(`/oteller/${otelId}/oda-tipleri`));
    return odaTipiOnbellek.get(otelId);
  }

  async function sezonTablosunuCiz(otelId) {
    const govde = $('seasonPrices');
    document.querySelectorAll('#seasonTabs .city-tab').forEach((t) => {
      const aktif = Number(t.dataset.otel) === otelId;
      t.classList.toggle('active', aktif);
      t.setAttribute('aria-selected', String(aktif));
    });
    try {
      const tipler = await odaTipleriniGetir(otelId);
      const satirlar = [];
      tipler.forEach((tip) => {
        sezonlar.filter((s) => s.otel_id === otelId && s.tip_adi === tip.tip_adi).forEach((s) => {
          satirlar.push(`<tr><td>◷ ${escapeHtml(tip.tip_adi)}</td><td>${tarihYaz(s.baslangic_tarihi)} – ${tarihYaz(s.bitis_tarihi)}</td><td>${fiyatHtml(s.fiyat)}</td></tr>`);
        });
        satirlar.push(`<tr><td>◷ ${escapeHtml(tip.tip_adi)}</td><td>Sezon dışı</td><td>${fiyatHtml(tip.temel_fiyat)}</td></tr>`);
      });
      govde.innerHTML = satirlar.join('') || '<tr><td colspan="3">Bu otel için fiyat bilgisi yok.</td></tr>';
      fiyatlariGuncelle();
    } catch (hata) {
      govde.innerHTML = `<tr><td colspan="3">${escapeHtml(hata.message)}</td></tr>`;
    }
  }

  function sezonSekmeleriniCiz() {
    $('seasonTabs').innerHTML = oteller.map((otel) =>
      `<button class="city-tab" role="tab" aria-selected="false" data-otel="${otel.otel_id}">${escapeHtml(otel.otel_adi)}</button>`).join('');
    $('seasonTabs').querySelectorAll('.city-tab').forEach((t) => t.addEventListener('click', () => sezonTablosunuCiz(Number(t.dataset.otel))));
    if (oteller.length) sezonTablosunuCiz(oteller[0].otel_id);
  }

  // ---------- Müsaitlik araması ----------
  const otelSelect = $('otelSelect');
  const checkinInput = $('checkinInput');
  const checkoutInput = $('checkoutInput');
  const guestSelect = $('guestSelect');
  const bookingMessage = $('bookingMessage');

  checkinInput.min = gunStr(0);
  checkinInput.value = gunStr(1);
  checkoutInput.min = gunStr(1);
  checkoutInput.value = gunStr(3);
  checkinInput.addEventListener('change', () => {
    if (!checkinInput.value) return;
    const ertesiGun = new Date(`${checkinInput.value}T12:00:00`);
    ertesiGun.setDate(ertesiGun.getDate() + 1);
    checkoutInput.min = ertesiGun.toLocaleDateString('sv-SE');
    if (!checkoutInput.value || checkoutInput.value <= checkinInput.value) checkoutInput.value = checkoutInput.min;
  });

  function otelSeciminiDoldur() {
    otelSelect.innerHTML = '<option value="">Otel seçin</option>' + oteller.map((o) =>
      `<option value="${o.otel_id}">${escapeHtml(o.otel_adi)} — ${escapeHtml(o.adres || '')}</option>`).join('');
  }

  async function musaitlikAra() {
    const arama = { otel_id: otelSelect.value, giris: checkinInput.value, cikis: checkoutInput.value, kisi: guestSelect.value };
    if (!arama.otel_id) { bookingMessage.textContent = 'Lütfen bir otel seçin.'; otelSelect.focus(); return; }
    if (!arama.giris || !arama.cikis) { bookingMessage.textContent = 'Lütfen giriş ve çıkış tarihlerini seçin.'; return; }
    if (arama.cikis <= arama.giris) { bookingMessage.textContent = 'Çıkış tarihi, giriş tarihinden sonra olmalıdır.'; checkoutInput.focus(); return; }

    bookingMessage.textContent = 'Müsaitlik kontrol ediliyor…';
    try {
      const sonuc = await api(`/musaitlik?${new URLSearchParams(arama)}`);
      sonArama = sonuc;
      bookingMessage.textContent = '';
      odaKartlariniCiz(sonuc);
    } catch (hata) {
      bookingMessage.textContent = hata.message;
    }
  }

  function odaKartlariniCiz(sonuc) {
    const bolum = $('musaitlik');
    bolum.hidden = false;
    $('availabilitySummary').textContent = `${sonuc.otel.otel_adi} · ${tarihYaz(sonuc.giris)} – ${tarihYaz(sonuc.cikis)} · ${sonuc.gece} gece · ${sonuc.kisi} kişi`;
    $('roomGrid').innerHTML = sonuc.oda_tipleri.map((tip) => {
      let engel = '';
      if (!tip.kapasite_uygun) engel = `Bu oda en fazla ${tip.kapasite} kişiliktir.`;
      else if (tip.bos_oda === 0) engel = 'Seçtiğiniz tarihlerde boş oda yok.';
      return `
        <article class="room-card${engel ? ' is-disabled' : ''}">
          <div class="room-card-head"><h3>${escapeHtml(tip.tip_adi)}</h3><span class="badge ${tip.bos_oda > 0 ? 'badge-ok' : 'badge-muted'}">${tip.bos_oda > 0 ? `${tip.bos_oda} oda müsait` : 'Dolu'}</span></div>
          <p class="room-desc">${escapeHtml(tip.aciklama || '')}</p>
          <p class="room-meta">♙ En fazla ${tip.kapasite} kişi</p>
          <div class="room-price">
            <div>${fiyatHtml(tip.toplam_tutar)}<small>${sonuc.gece} gece toplam · gecelik ort. ${formatTRY(tip.gecelik_ortalama)}</small></div>
            <button type="button" class="button button-primary" data-oda-tipi="${escapeHtml(tip.tip_adi)}" ${engel ? 'disabled' : ''}>Rezervasyon yap</button>
          </div>
          ${engel ? `<p class="room-warning">${engel}</p>` : ''}
        </article>`;
    }).join('') || '<p class="empty-state">Bu otelde tanımlı oda bulunmuyor.</p>';
    $('roomGrid').querySelectorAll('[data-oda-tipi]').forEach((d) => d.addEventListener('click', () => {
      rezervasyonModali(sonuc, sonuc.oda_tipleri.find((t) => t.tip_adi === d.dataset.odaTipi));
    }));
    fiyatlariGuncelle();
    bolum.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('bookingForm').addEventListener('submit', (olay) => {
    olay.preventDefault();
    musaitlikAra();
  });

  // ---------- Rezervasyon ----------
  function rezervasyonModali(arama, tip) {
    const aktif = oturum.al();
    const misafirHesabi = aktif?.kullanici?.rol === 'misafir';
    const misafirAlanlari = misafirHesabi
      ? `<p class="full form-note">Rezervasyon <strong>${escapeHtml(aktif.kullanici.ad_soyad)}</strong> adına oluşturulacak.</p>`
      : `<p class="full form-note">Hesabınız varsa <a href="#" data-giris>giriş yapın</a>; rezervasyonlarınızı panelden takip edebilirsiniz.</p>
        <label class="form-field"><span>Ad</span><input name="ad" required maxlength="50" autocomplete="given-name" /></label>
        <label class="form-field"><span>Soyad</span><input name="soyad" required maxlength="50" autocomplete="family-name" /></label>
        <label class="form-field"><span>TC / Pasaport no</span><input name="tc_pasaport" required pattern="[A-Za-z0-9]{5,20}" maxlength="20" /></label>
        <label class="form-field"><span>Telefon</span><input name="telefon" type="tel" maxlength="20" autocomplete="tel" /></label>
        <label class="form-field full"><span>E-posta</span><input name="email" type="email" maxlength="50" autocomplete="email" /></label>`;

    const modal = modalAc('Rezervasyonu tamamlayın', `
      <dl class="summary-list">
        <div><dt>Otel</dt><dd>${escapeHtml(arama.otel.otel_adi)}</dd></div>
        <div><dt>Oda tipi</dt><dd>${escapeHtml(tip.tip_adi)}</dd></div>
        <div><dt>Tarihler</dt><dd>${tarihYaz(arama.giris)} – ${tarihYaz(arama.cikis)} (${arama.gece} gece)</dd></div>
        <div><dt>Kişi</dt><dd>${arama.kisi}</dd></div>
        <div><dt>Tahmini oda tutarı</dt><dd><strong>${formatTRY(tip.toplam_tutar)}</strong></dd></div>
      </dl>
      <form class="form-grid" id="rezervasyonFormu">
        ${misafirAlanlari}
        <p class="form-error full" role="alert"></p>
        <button class="button button-primary full" type="submit">Rezervasyonu onayla</button>
      </form>`);

    modal.el.querySelector('[data-giris]')?.addEventListener('click', (olay) => {
      olay.preventDefault();
      modal.kapat();
      girisModali({ basarili: () => { oturumDugmesiniGuncelle(); rezervasyonModali(arama, tip); } });
    });

    modal.el.querySelector('#rezervasyonFormu').addEventListener('submit', (olay) => {
      olay.preventDefault();
      formGonder(olay.target, async (veri) => {
        const rezervasyon = await api('/rezervasyonlar', {
          method: 'POST',
          body: { ...veri, otel_id: arama.otel.otel_id, oda_tipi: tip.tip_adi, kisi_sayisi: arama.kisi, giris_tarihi: arama.giris, cikis_tarihi: arama.cikis },
        });
        modal.govde.innerHTML = `
          <div class="success-box">
            <div class="success-icon">✓</div>
            <h4>Rezervasyonunuz alındı</h4>
            <p>Rezervasyon numaranız <strong>#${rezervasyon.rezervasyon_id}</strong>. Check-in sırasında bu numarayı resepsiyona iletmeniz yeterli.</p>
            ${rezervasyon.email ? `<p>Onay e-postası <strong>${escapeHtml(rezervasyon.email)}</strong> adresine gönderildi.</p>` : ''}
            ${misafirHesabi ? '<a class="button button-primary" href="panel.html">Rezervasyonlarıma git</a>' : ''}
          </div>`;
        showToast(`Rezervasyon #${rezervasyon.rezervasyon_id} oluşturuldu.`);
        musaitlikAra();
      });
    });
  }

  // ---------- Başlangıç ----------
  async function baslat() {
    try {
      [oteller, sezonlar] = await Promise.all([api('/oteller'), api('/sezon-fiyatlari')]);
      otelKartlariniCiz();
      otelSeciminiDoldur();
      hizmetFiltreleriniCiz();
      fiyatAraliginiAyarla();
      filtreleriUygula();
      sezonSekmeleriniCiz();
    } catch (hata) {
      const mesaj = `<p class="loading-text">${escapeHtml(hata.message)}</p>`;
      track.innerHTML = mesaj;
      resultList.innerHTML = mesaj;
      otelSelect.innerHTML = '<option value="">Oteller yüklenemedi</option>';
      showToast(hata.message, 'hata');
    }
  }

  baslat();
})();
