-- Check-in yapılmışsa gerçek, yapılmamışsa planlanan tarihler kullanılır.
CREATE OR REPLACE VIEW BugununMisafirleri AS
SELECT r.rezervasyon_id,
       r.otel_id,
       r.misafir_tc_pasaport,
       CONCAT_WS(' ', m.ad, m.soyad)            AS misafir_adisoyadi,
       r.oda_tipi,
       COALESCE(k.gercek_giris, r.giris_tarihi) AS giris_tarihi,
       COALESCE(k.gercek_cikis, r.cikis_tarihi) AS cikis_tarihi,
       IF(COALESCE(k.gercek_giris, r.giris_tarihi) = CURDATE(), 'Giriş', 'Çıkış') AS islem_turu,
       r.durum
FROM rezervasyon r
JOIN misafir m        ON m.tc_pasaport = r.misafir_tc_pasaport
LEFT JOIN konaklama k ON k.rezervasyon_id = r.rezervasyon_id
WHERE r.durum = TRUE
  AND CURDATE() IN (COALESCE(k.gercek_giris, r.giris_tarihi),
                    COALESCE(k.gercek_cikis, r.cikis_tarihi));

CREATE OR REPLACE VIEW OdaDurumu AS
SELECT o.otel_id,
       o.oda_no,
       o.tip_adi,
       o.kat,
       o.durum      AS oda_durumu,
       MAX(t.tarih) AS son_temizlik_tarihi
FROM oda o
LEFT JOIN temizlik_kaydi t
       ON t.otel_id = o.otel_id AND t.oda_no = o.oda_no AND t.durum = TRUE
GROUP BY o.otel_id, o.oda_no, o.tip_adi, o.kat, o.durum;
