-- İndeks öncesi performans testleri
EXPLAIN ANALYZE
SELECT * FROM rezervasyon
WHERE otel_id = 1 AND oda_tipi = 'Standart'
  AND giris_tarihi < '2026-07-01' AND cikis_tarihi > '2026-06-01';

EXPLAIN ANALYZE
SELECT * FROM konaklama WHERE otel_id = 1 AND oda_no = 101;

EXPLAIN ANALYZE
SELECT * FROM misafir WHERE email = 'misafir1@example.com';

-- Oda numarası ve e-posta için FK ve UNIQUE indeksleri zaten var, yalnızca tarih indeksleri eklenir.
CREATE INDEX idx_rezervasyon_tarih     ON rezervasyon (otel_id, oda_tipi, giris_tarihi, cikis_tarihi);
CREATE INDEX idx_konaklama_tarih       ON konaklama (otel_id, gercek_giris, gercek_cikis);
CREATE INDEX idx_odeme_tarih_konaklama ON odeme (tarih, konaklama_id);

-- İndeks sonrası performans testleri
EXPLAIN ANALYZE
SELECT * FROM rezervasyon
WHERE otel_id = 1 AND oda_tipi = 'Standart'
  AND giris_tarihi < '2026-07-01' AND cikis_tarihi > '2026-06-01';

EXPLAIN ANALYZE
SELECT * FROM konaklama WHERE otel_id = 1 AND oda_no = 101;

EXPLAIN ANALYZE
SELECT * FROM misafir WHERE email = 'misafir1@example.com';
