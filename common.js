// Ana sayfa ve panelin ortak yardımcıları: API çağrısı, oturum, tema, bildirim ve modal.
const API_BASE = '/api';
const OTURUM_ANAHTARI = 'otelrezerv-oturum';
const TEMA_ANAHTARI = 'otelrezerv-theme';

function escapeHtml(deger) {
  return String(deger ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatTRY(deger) {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(Number(deger) || 0);
}

function tarihYaz(metin) {
  if (!metin) return '—';
  const [yil, ay, gun] = String(metin).slice(0, 10).split('-');
  return `${gun}.${ay}.${yil}`;
}

function tarihSaatYaz(metin) {
  if (!metin) return '—';
  return `${tarihYaz(metin)} ${String(metin).slice(11, 16)}`;
}

// Yerel tarihi 'YYYY-AA-GG' olarak verir (sv-SE yerel ayarı bu biçimi kullanır).
function gunStr(gunFarki = 0) {
  const tarih = new Date();
  tarih.setDate(tarih.getDate() + gunFarki);
  return tarih.toLocaleDateString('sv-SE');
}

const oturum = {
  al() {
    try { return JSON.parse(localStorage.getItem(OTURUM_ANAHTARI)); } catch { return null; }
  },
  kaydet(veri) {
    try { localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(veri)); } catch { /* depolama kapalıysa oturum sayfa boyunca kalır */ }
  },
  sil() {
    try { localStorage.removeItem(OTURUM_ANAHTARI); } catch { /* yok say */ }
  },
};

async function api(yol, { method = 'GET', body } = {}) {
  const basliklar = {};
  const aktifOturum = oturum.al();
  if (aktifOturum?.token) basliklar.Authorization = `Bearer ${aktifOturum.token}`;
  if (body !== undefined) basliklar['Content-Type'] = 'application/json';

  let yanit;
  try {
    yanit = await fetch(API_BASE + yol, { method, headers: basliklar, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Backend çalışıyor mu?');
  }
  if (yanit.status === 204) return null;
  const veri = await yanit.json().catch(() => ({}));
  if (yanit.status === 401 && aktifOturum?.token) oturum.sil();
  if (!yanit.ok) throw new Error(veri.hata || `İstek başarısız oldu (${yanit.status}).`);
  return veri;
}

let bildirimZamanlayici;
function showToast(mesaj, tur = 'bilgi') {
  const kutu = document.getElementById('toast');
  if (!kutu) return;
  kutu.textContent = mesaj;
  kutu.classList.toggle('error', tur === 'hata');
  kutu.classList.add('show');
  clearTimeout(bildirimZamanlayici);
  bildirimZamanlayici = setTimeout(() => kutu.classList.remove('show'), 3600);
}

function temaKur() {
  const kok = document.documentElement;
  const dugme = document.getElementById('themeToggle');
  try {
    const kayitli = localStorage.getItem(TEMA_ANAHTARI);
    if (kayitli === 'dark' || kayitli === 'light') kok.dataset.theme = kayitli;
  } catch { /* yok say */ }
  const guncelle = () => {
    const koyu = kok.dataset.theme === 'dark';
    dugme?.setAttribute('aria-pressed', String(koyu));
    dugme?.setAttribute('aria-label', koyu ? 'Açık temaya geç' : 'Koyu temaya geç');
  };
  guncelle();
  dugme?.addEventListener('click', () => {
    kok.dataset.theme = kok.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(TEMA_ANAHTARI, kok.dataset.theme); } catch { /* yok say */ }
    guncelle();
  });
}

function modalAc(baslik, icerik) {
  const katman = document.createElement('div');
  katman.className = 'modal-overlay';
  katman.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalBaslik">
      <div class="modal-head"><h3 id="modalBaslik">${escapeHtml(baslik)}</h3><button type="button" class="modal-close" aria-label="Kapat">×</button></div>
      <div class="modal-body">${icerik}</div>
    </div>`;
  const oncekiOdak = document.activeElement;
  const kapat = () => {
    katman.remove();
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', escKapat);
    oncekiOdak?.focus?.();
  };
  const escKapat = (olay) => { if (olay.key === 'Escape') kapat(); };
  document.addEventListener('keydown', escKapat);
  katman.addEventListener('click', (olay) => { if (olay.target === katman) kapat(); });
  katman.querySelector('.modal-close').addEventListener('click', kapat);
  document.body.append(katman);
  document.body.classList.add('modal-open');
  setTimeout(() => katman.querySelector('input:not([type=hidden]), select, textarea')?.focus(), 30);
  return { el: katman, kapat, govde: katman.querySelector('.modal-body') };
}

function formVerisi(form) {
  return Object.fromEntries(new FormData(form).entries());
}

// Form gönderimi sırasında düğmeyi kilitler, hatayı formun altında gösterir.
async function formGonder(form, islem) {
  const dugme = form.querySelector('button[type=submit]');
  const mesaj = form.querySelector('.form-error');
  if (mesaj) mesaj.textContent = '';
  if (dugme) dugme.disabled = true;
  try {
    await islem(formVerisi(form));
  } catch (hata) {
    if (mesaj) mesaj.textContent = hata.message;
    else showToast(hata.message, 'hata');
  } finally {
    if (dugme) dugme.disabled = false;
  }
}

function girisModali({ basarili, sekme = 'giris' } = {}) {
  const modal = modalAc('Hesabınıza giriş yapın', `
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab" data-sekme="giris" role="tab">Giriş Yap</button>
      <button type="button" class="auth-tab" data-sekme="kayit" role="tab">Kayıt Ol</button>
    </div>
    <form class="form-grid" data-form="giris">
      <label class="form-field full"><span>Kullanıcı adı</span><input name="kullanici_adi" autocomplete="username" required maxlength="50" /></label>
      <label class="form-field full"><span>Şifre</span><input name="sifre" type="password" autocomplete="current-password" required /></label>
      <p class="form-error full" role="alert"></p>
      <button class="button button-primary full" type="submit">Giriş yap</button>
    </form>
    <form class="form-grid" data-form="kayit" hidden>
      <label class="form-field"><span>Ad</span><input name="ad" required maxlength="50" autocomplete="given-name" /></label>
      <label class="form-field"><span>Soyad</span><input name="soyad" required maxlength="50" autocomplete="family-name" /></label>
      <label class="form-field"><span>TC / Pasaport no</span><input name="tc_pasaport" required pattern="[A-Za-z0-9]{5,20}" maxlength="20" /></label>
      <label class="form-field"><span>Telefon</span><input name="telefon" type="tel" maxlength="20" autocomplete="tel" /></label>
      <label class="form-field full"><span>E-posta</span><input name="email" type="email" maxlength="50" autocomplete="email" /></label>
      <label class="form-field"><span>Kullanıcı adı</span><input name="kullanici_adi" required maxlength="50" autocomplete="username" /></label>
      <label class="form-field"><span>Şifre (en az 6 karakter)</span><input name="sifre" type="password" required minlength="6" autocomplete="new-password" /></label>
      <p class="form-error full" role="alert"></p>
      <button class="button button-primary full" type="submit">Hesap oluştur</button>
    </form>`);

  const sekmeSec = (ad) => {
    modal.el.querySelectorAll('.auth-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.sekme === ad);
      t.setAttribute('aria-selected', String(t.dataset.sekme === ad));
    });
    modal.el.querySelectorAll('form[data-form]').forEach((f) => { f.hidden = f.dataset.form !== ad; });
    modal.el.querySelector(`form[data-form="${ad}"] input`)?.focus();
  };
  modal.el.querySelectorAll('.auth-tab').forEach((t) => t.addEventListener('click', () => sekmeSec(t.dataset.sekme)));
  sekmeSec(sekme);

  const tamamla = (veri) => {
    oturum.kaydet(veri);
    modal.kapat();
    showToast(`Hoş geldiniz, ${veri.kullanici.ad_soyad}.`);
    basarili?.(veri);
  };
  modal.el.querySelector('form[data-form="giris"]').addEventListener('submit', (olay) => {
    olay.preventDefault();
    formGonder(olay.target, async (veri) => tamamla(await api('/auth/giris', { method: 'POST', body: veri })));
  });
  modal.el.querySelector('form[data-form="kayit"]').addEventListener('submit', (olay) => {
    olay.preventDefault();
    formGonder(olay.target, async (veri) => tamamla(await api('/auth/kayit', { method: 'POST', body: veri })));
  });
  return modal;
}

temaKur();
