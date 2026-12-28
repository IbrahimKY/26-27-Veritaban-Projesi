DELIMITER //

DROP PROCEDURE IF EXISTS check_out_yap//

CREATE PROCEDURE check_out_yap(
    IN p_konaklama_id INT,
    IN p_dekont_no    VARCHAR(50),
    IN p_tutar        DECIMAL(12,2),
    IN p_odeme_turu   VARCHAR(50)
)
BEGIN
    DECLARE v_kayit_sayisi INT;
    DECLARE v_gercek_giris DATE;
    DECLARE v_gercek_cikis DATE;
    DECLARE v_toplam_borc  DECIMAL(12,2);
    DECLARE v_onceki_odeme DECIMAL(12,2);
    DECLARE v_kalan_borc   DECIMAL(12,2);
    DECLARE v_yeni_odeme   DECIMAL(12,2) DEFAULT COALESCE(p_tutar, 0);
    DECLARE v_mesaj        VARCHAR(128);

    -- Herhangi bir adım hata verirse tüm işlem geri alınır ve hata çağırana iletilir.
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Konaklama satırı kilitlenir, böylece aynı konaklama için eşzamanlı ödeme ve check-out yapılamaz.
    SELECT COUNT(*), MAX(gercek_giris), MAX(gercek_cikis) INTO v_kayit_sayisi, v_gercek_giris, v_gercek_cikis
    FROM konaklama
    WHERE rezervasyon_id = p_konaklama_id
    FOR UPDATE;

    IF v_kayit_sayisi = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Konaklama kaydi bulunamadi!';
    END IF;

    IF v_gercek_cikis IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bu konaklama zaten kapatilmis!';
    END IF;

    IF CURDATE() <= v_gercek_giris THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-out icin giris tarihinden sonra en az bir gun gecmelidir!';
    END IF;

    CALL sp_KonaklamaToplamTutar(p_konaklama_id, v_toplam_borc);

    SELECT COALESCE(SUM(tutar), 0) INTO v_onceki_odeme
    FROM odeme
    WHERE konaklama_id = p_konaklama_id;

    SET v_kalan_borc = v_toplam_borc - v_onceki_odeme;

    IF v_kalan_borc < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Onceki odemeler toplam konaklama tutarini asiyor!';
    END IF;

    -- Check-out için kalan borcun tamamı ödenmelidir; borç yoksa ödeme alınmaz.
    IF v_yeni_odeme <> v_kalan_borc THEN
        SET v_mesaj = CONCAT('Odeme tutari kalan borca esit olmalidir! Kalan borc: ', v_kalan_borc);
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mesaj;
    END IF;

    IF v_yeni_odeme > 0 AND (TRIM(COALESCE(p_dekont_no, '')) = '' OR TRIM(COALESCE(p_odeme_turu, '')) = '') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Dekont numarasi veya odeme turu gecersiz!';
    END IF;

    -- Oda durumu kontrolünü checkout_kontrol, odayı Temizlikte yapmayı checkout_oda_durumu trigger'ı üstlenir.
    UPDATE konaklama
    SET gercek_cikis = CURDATE()
    WHERE rezervasyon_id = p_konaklama_id;

    IF v_yeni_odeme > 0 THEN
        INSERT INTO odeme (dekont_no, tarih, konaklama_id, tutar, odeme_turu)
        VALUES (p_dekont_no, CURDATE(), p_konaklama_id, v_yeni_odeme, p_odeme_turu);
    END IF;

    COMMIT;

    SELECT p_konaklama_id AS konaklama_id,
           v_toplam_borc  AS toplam_borc,
           v_onceki_odeme AS onceki_odemeler,
           v_yeni_odeme   AS yeni_odeme,
           'Check-out islemi basariyla tamamlandi.' AS sonuc;
END //

DELIMITER ;
