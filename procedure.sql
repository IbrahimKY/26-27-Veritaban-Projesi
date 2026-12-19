DELIMITER //

DROP FUNCTION IF EXISTS fn_MaxKullanilanOda//

-- Her gece [giris, cikis) ayrı sayılır; açık konaklama planlanan çıkışa kadar dolu kabul edilir.
CREATE FUNCTION fn_MaxKullanilanOda(
    p_otel_id      INT,
    p_tip_adi      VARCHAR(50),
    p_giris        DATE,
    p_cikis        DATE,
    p_haric_rez_id INT
)
RETURNS INT
READS SQL DATA
BEGIN
    DECLARE v_gece DATE DEFAULT p_giris;
    DECLARE v_max  INT  DEFAULT 0;

    WHILE v_gece < p_cikis DO
        SET v_max = GREATEST(v_max, (
            SELECT COUNT(*)
            FROM rezervasyon r
            LEFT JOIN konaklama k ON k.rezervasyon_id = r.rezervasyon_id
            WHERE r.otel_id = p_otel_id
              AND r.oda_tipi = p_tip_adi
              AND r.rezervasyon_id <> COALESCE(p_haric_rez_id, 0)
              AND (
                    (k.rezervasyon_id IS NULL AND r.durum = TRUE
                     AND r.giris_tarihi <= v_gece AND r.cikis_tarihi > v_gece)
                 OR (k.rezervasyon_id IS NOT NULL AND k.gercek_giris <= v_gece
                     AND COALESCE(k.gercek_cikis,
                                  GREATEST(r.cikis_tarihi, CURDATE() + INTERVAL 1 DAY)) > v_gece)
              )
        ));
        SET v_gece = v_gece + INTERVAL 1 DAY;
    END WHILE;

    RETURN v_max;
END //

DROP PROCEDURE IF EXISTS sp_BosOdalar//

CREATE PROCEDURE sp_BosOdalar(
    IN p_otel_id INT,
    IN p_tip_adi VARCHAR(50),
    IN p_giris   DATE,
    IN p_cikis   DATE
)
BEGIN
    DECLARE v_toplam_oda INT;
    DECLARE v_bos_oda    INT;

    IF p_otel_id IS NULL OR TRIM(COALESCE(p_tip_adi, '')) = ''
       OR p_giris IS NULL OR p_cikis IS NULL OR p_giris >= p_cikis THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Otel, oda tipi veya tarih parametreleri gecersiz!';
    END IF;

    SELECT COUNT(*) INTO v_toplam_oda
    FROM oda
    WHERE otel_id = p_otel_id AND tip_adi = p_tip_adi;

    IF v_toplam_oda = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bu otelde secilen oda tipinde oda bulunmamaktadir!';
    END IF;

    SET v_bos_oda = GREATEST(
        v_toplam_oda - fn_MaxKullanilanOda(p_otel_id, p_tip_adi, p_giris, p_cikis, NULL), 0);

    -- Rezervasyonlar fiziksel odaya atanmadığı için boş kapasite kadar fiziksel oda listelenir.
    SELECT o.otel_id, o.oda_no, o.tip_adi, o.kat
    FROM oda o
    WHERE o.otel_id = p_otel_id
      AND o.tip_adi = p_tip_adi
      AND (o.durum <> 'Temizlikte' OR p_giris > CURDATE())
      AND NOT EXISTS (
          SELECT 1
          FROM konaklama k
          JOIN rezervasyon r ON r.rezervasyon_id = k.rezervasyon_id
          WHERE k.otel_id = o.otel_id
            AND k.oda_no = o.oda_no
            AND k.gercek_giris < p_cikis
            AND COALESCE(k.gercek_cikis,
                         GREATEST(r.cikis_tarihi, CURDATE() + INTERVAL 1 DAY)) > p_giris
      )
    ORDER BY o.oda_no
    LIMIT v_bos_oda;
END //

DROP PROCEDURE IF EXISTS sp_KonaklamaToplamTutar//

CREATE PROCEDURE sp_KonaklamaToplamTutar(
    IN  p_konaklama_id INT,
    OUT p_toplam       DECIMAL(12,2)
)
BEGIN
    DECLARE v_otel_id      INT;
    DECLARE v_tip_adi      VARCHAR(50);
    DECLARE v_giris        DATE;
    DECLARE v_cikis        DATE;
    DECLARE v_temel_fiyat  DECIMAL(10,2);
    DECLARE v_sezon_gece   INT;
    DECLARE v_sezon_tutar  DECIMAL(12,2);
    DECLARE v_hizmet_tutar DECIMAL(12,2);
    DECLARE v_kayit_yok    BOOLEAN DEFAULT FALSE;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_kayit_yok = TRUE;

    SET p_toplam = NULL;

    -- Açık konaklamada çıkış tarihi olarak bugün kullanılır.
    SELECT k.otel_id, r.oda_tipi, k.gercek_giris, COALESCE(k.gercek_cikis, CURDATE()), ot.temel_fiyat
    INTO v_otel_id, v_tip_adi, v_giris, v_cikis, v_temel_fiyat
    FROM konaklama k
    JOIN rezervasyon r ON r.rezervasyon_id = k.rezervasyon_id AND r.otel_id = k.otel_id
    JOIN oda_tipi ot   ON ot.otel_id = r.otel_id AND ot.tip_adi = r.oda_tipi
    WHERE k.rezervasyon_id = p_konaklama_id;

    IF v_kayit_yok THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Konaklama kaydi bulunamadi!';
    END IF;

    -- Sezonlar [baslangic, bitis) aralığındadır ve çakışmaz; sezon geceleri sezon fiyatıyla, kalanlar temel fiyatla hesaplanır.
    SELECT COALESCE(SUM(DATEDIFF(LEAST(v_cikis, bitis_tarihi), GREATEST(v_giris, baslangic_tarihi))), 0),
           COALESCE(SUM(DATEDIFF(LEAST(v_cikis, bitis_tarihi), GREATEST(v_giris, baslangic_tarihi)) * temel_fiyat), 0)
    INTO v_sezon_gece, v_sezon_tutar
    FROM sezon_fiyati
    WHERE otel_id = v_otel_id
      AND tip_adi = v_tip_adi
      AND v_giris < bitis_tarihi
      AND v_cikis > baslangic_tarihi;

    SELECT COALESCE(SUM(kh.adet * eh.birim_fiyat), 0)
    INTO v_hizmet_tutar
    FROM konaklama_hizmeti kh
    JOIN ek_hizmet eh ON eh.otel_id = kh.otel_id AND eh.hizmet_adi = kh.hizmet_adi
    WHERE kh.konaklama_id = p_konaklama_id
      AND kh.tarih BETWEEN v_giris AND v_cikis;

    SET p_toplam = (DATEDIFF(v_cikis, v_giris) - v_sezon_gece) * v_temel_fiyat
                 + v_sezon_tutar
                 + v_hizmet_tutar;
END //

DROP PROCEDURE IF EXISTS sp_AylikRapor//

CREATE PROCEDURE sp_AylikRapor(
    IN p_otel_id INT,
    IN p_yil     INT,
    IN p_ay      INT
)
BEGIN
    DECLARE v_ay_basi    DATE;
    DECLARE v_ay_sonu    DATE;
    DECLARE v_rapor_sonu DATE;
    DECLARE v_toplam_oda INT;
    DECLARE v_dolu_gece  INT;
    DECLARE v_gelir      DECIMAL(12,2);

    IF p_yil NOT BETWEEN 1000 AND 9999 OR p_ay NOT BETWEEN 1 AND 12
       OR p_yil IS NULL OR p_ay IS NULL OR (p_yil = 9999 AND p_ay = 12) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Yil veya ay parametresi gecersiz!';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM otel WHERE otel_id = p_otel_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Otel bulunamadi!';
    END IF;

    SET v_ay_basi = MAKEDATE(p_yil, 1) + INTERVAL (p_ay - 1) MONTH;
    SET v_ay_sonu = v_ay_basi + INTERVAL 1 MONTH;

    -- İçinde bulunulan ay için yalnızca bugüne kadar tamamlanan geceler sayılır; gelecek aylar boş döner.
    SET v_rapor_sonu = GREATEST(v_ay_basi, LEAST(v_ay_sonu, CURDATE()));

    SELECT COUNT(*) INTO v_toplam_oda FROM oda WHERE otel_id = p_otel_id;

    SELECT COALESCE(SUM(DATEDIFF(LEAST(COALESCE(gercek_cikis, v_rapor_sonu), v_rapor_sonu),
                                 GREATEST(gercek_giris, v_ay_basi))), 0)
    INTO v_dolu_gece
    FROM konaklama
    WHERE otel_id = p_otel_id
      AND gercek_giris < v_rapor_sonu
      AND COALESCE(gercek_cikis, v_rapor_sonu) > v_ay_basi;

    SELECT COALESCE(SUM(o.tutar), 0)
    INTO v_gelir
    FROM odeme o
    JOIN konaklama k ON k.rezervasyon_id = o.konaklama_id
    WHERE k.otel_id = p_otel_id
      AND o.tarih >= v_ay_basi
      AND o.tarih <  LEAST(v_ay_sonu, CURDATE() + INTERVAL 1 DAY);

    SELECT v_toplam_oda                                   AS toplam_oda,
           v_dolu_gece                                    AS dolu_gece,
           v_toplam_oda * DATEDIFF(v_rapor_sonu, v_ay_basi) AS mumkun_gece,
           COALESCE(ROUND(v_dolu_gece * 100
                / NULLIF(v_toplam_oda * DATEDIFF(v_rapor_sonu, v_ay_basi), 0), 2), 0) AS doluluk_orani_yuzde,
           v_gelir                                        AS toplam_gelir;
END //

DELIMITER ;
