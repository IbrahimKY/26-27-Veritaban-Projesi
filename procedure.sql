-- Yorum satırlarında prosedürlerin nasıl işlevleri olduğu anlatılıyor.

-- 1) Tarih aralığı + oda tipine göre boş odalar
-- Verilen tipteki odalardan o tarih aralığında aktif bir konaklamaya (check-in yapılmış ve tarihleri çakışan) atanmamış olanları listeler.
DELIMITER //

CREATE PROCEDURE sp_BosOdalar(
    IN p_tip_adi VARCHAR(50),
    IN p_giris DATE,
    IN p_cikis DATE
)
BEGIN
    SELECT o.oda_no, o.kat
    FROM oda o
    WHERE o.tip_adi = p_tip_adi
      AND o.oda_no NOT IN (
          SELECT k.oda_no
          FROM konaklama k
          JOIN rezervasyon r ON r.rezervasyon_id = k.rezervasyon_id
          WHERE r.durum = TRUE
            AND p_giris < r.cikis_tarihi
            AND p_cikis  > r.giris_tarihi
      );
END //

DELIMITER ;

-- Çağırma örneği:
-- CALL sp_BosOdalar('Standart', '2026-12-10', '2026-12-13');


-- --------------------------------------------------------------------------------------------

-- 2) Bir konaklamanın toplam tutarı 
-- Gece sayısı x oda tipinin gecelik fiyatı, artı o konaklamaya eklenmiş ek hizmetlerin toplamı.

DELIMITER //

CREATE PROCEDURE sp_KonaklamaToplamTutar(
    IN p_rezervasyon_id INT,
    OUT p_toplam INT
)
BEGIN
    DECLARE v_gece INT;
    DECLARE v_gecelik_fiyat INT;
    DECLARE v_hizmet_toplam INT;

    SELECT DATEDIFF(cikis_tarihi, giris_tarihi) INTO v_gece
    FROM rezervasyon
    WHERE rezervasyon_id = p_rezervasyon_id;

    SELECT ot.temel_fiyat INTO v_gecelik_fiyat
    FROM rezervasyon r
    JOIN oda_tipi ot ON ot.tip_adi = r.oda_tipi
    WHERE r.rezervasyon_id = p_rezervasyon_id;

    SELECT IFNULL(SUM(kh.adet * eh.birim_fiyat), 0) INTO v_hizmet_toplam
    FROM konaklama_hizmeti kh
    JOIN ek_hizmet eh ON eh.hizmet_adi = kh.hizmet_adi
    WHERE kh.konaklama_id = p_rezervasyon_id;

    SET p_toplam = (v_gece * v_gecelik_fiyat) + v_hizmet_toplam;
END //

DELIMITER ;

-- Çağırma örneği:
-- CALL sp_KonaklamaToplamTutar(5, @toplam);
-- SELECT @toplam;



-- 3) Aylık doluluk oranı ve gelir raporu
-- O ay içindeki gerçekleşen konaklama gecelerini (ay sınırlarına kırpılmış) toplam mümkün geceye bölüp yüzde olarak verir; o aydaki ödemelerin toplamını da ekler.

DELIMITER //

CREATE PROCEDURE sp_AylikRapor(
    IN p_yil INT,
    IN p_ay INT
)
BEGIN
    DECLARE v_ay_basi DATE;
    DECLARE v_ay_sonu DATE;
    DECLARE v_toplam_oda INT;
    DECLARE v_dolu_gece INT;
    DECLARE v_mumkun_gece INT;
    DECLARE v_gelir INT;

    SET v_ay_basi = STR_TO_DATE(CONCAT(p_yil, '-', p_ay, '-01'), '%Y-%m-%d');
    SET v_ay_sonu = LAST_DAY(v_ay_basi);

    SELECT COUNT(*) INTO v_toplam_oda FROM oda;
    SET v_mumkun_gece = v_toplam_oda * DAY(v_ay_sonu);

    SELECT IFNULL(SUM(
        DATEDIFF(
            LEAST(IFNULL(gercek_cikis, v_ay_sonu), v_ay_sonu),
            GREATEST(gercek_giris, v_ay_basi)
        )
    ), 0) INTO v_dolu_gece
    FROM konaklama
    WHERE gercek_giris <= v_ay_sonu
      AND (gercek_cikis IS NULL OR gercek_cikis >= v_ay_basi);

    SELECT IFNULL(SUM(tutar), 0) INTO v_gelir
    FROM odeme
    WHERE tarih BETWEEN v_ay_basi AND v_ay_sonu;

    SELECT
        v_toplam_oda               AS toplam_oda,
        v_dolu_gece                AS dolu_gece,
        v_mumkun_gece              AS mumkun_gece,
        ROUND(v_dolu_gece / v_mumkun_gece * 100, 2) AS doluluk_orani_yuzde,
        v_gelir                    AS toplam_gelir;
END //

DELIMITER ;

-- Çağırma örneği:
-- CALL sp_AylikRapor(2026, 11);
