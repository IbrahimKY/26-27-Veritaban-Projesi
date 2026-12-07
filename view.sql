CREATE VIEW
    BugununMisafirleri AS
SELECT
    rezervasyon_id,
    misafir_adisoyadi,
    oda_tipi,
    durum
FROM
    rezervasyon
WHERE
    /*curdate() sunucunun lokal zamanını çeker*/
    giris_tarihi = curdate ()
    OR cikis_tarihi = curdate ();

CREATE VIEW
    OdaDurumu AS
SELECT
    o.oda_no,
    o.durum AS oda_durumu,
    /*bir odanın birden fazla temizlik kaydı olacağı için en son temizlik tarihi max ile çekilir */
    MAX(t.tarih) AS son_temizlik_tarihi
FROM
    oda o
    LEFT JOIN temizlik_kaydi t ON o.oda_no = t.oda_no
    AND t.durum = TRUE
GROUP BY
    o.oda_no,
    o.durum;