--NOT: bu transactionun mysqlde çalışması için tabloların InnoDB motorunu kullanması gerekir motor kontrolü "SHOW TABLE STATUS" ile motor seçimi ise tablonun sonuna "ENGINE = InnoDB" eklenerek tamamlanır
CREATE PROCEDURE check_out_yap(
    IN p_konaklama_id INT,
    IN p_dekont_no VARCHAR(50),
    IN p_tutar INT,
    IN p_odeme_turu VARCHAR(50)
)

BEGIN

    DECLARE v_oda_no INT;
    DECLARE v_gercek_giris DATE;
    DECLARE v_gercek_cikis DATE;
    DECLARE v_oda_durumu VARCHAR(20);
    DECLARE v_kayit_yok BOOLEAN DEFAULT FALSE;

    -- Konaklama kaydı bulunamazsa
    DECLARE CONTINUE HANDLER FOR NOT FOUND
        SET v_kayit_yok = TRUE;

    -- Herhangi bir SQL hatasında rollback
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- 1. Konaklama ve oda bilgilerini al
    SELECT
        k.oda_no,
        k.gercek_giris,
        k.gercek_cikis,
        o.durum

    INTO
        v_oda_no,
        v_gercek_giris,
        v_gercek_cikis,
        v_oda_durumu

    FROM konaklama k

    JOIN oda o
        ON k.oda_no = o.oda_no

    WHERE k.konaklama_id = p_konaklama_id

    FOR UPDATE;

    -- Kayıt kontrolü
    IF v_kayit_yok = TRUE THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Konaklama kaydi bulunamadi!';

    END IF;

    -- Check-in yapılmış mı?
    IF v_gercek_giris IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Bu konaklama icin check-in yapilmamis!';

    END IF;

    -- Daha önce check-out yapılmış mı?
    IF v_gercek_cikis IS NOT NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Bu konaklama zaten kapatilmis!';

    END IF;

    -- Oda dolu mu?
    IF v_oda_durumu <> 'Dolu' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Oda check-out icin uygun durumda degil!';

    END IF;

    -- Ödeme bilgileri kontrolü
    IF p_dekont_no IS NULL
       OR p_tutar IS NULL
       OR p_tutar < 0
       OR p_odeme_turu IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Odeme bilgileri gecersiz!';

    END IF;

    -- 2. Konaklamayı kapat
    UPDATE konaklama

    SET gercek_cikis = CURDATE()

    WHERE konaklama_id = p_konaklama_id;

    -- 3. Ödeme kaydını oluştur
    INSERT INTO odeme (
        dekont_no,
        tarih,
        konaklama_id,
        tutar,
        odeme_turu
    )

    VALUES (
        p_dekont_no,
        CURDATE(),
        p_konaklama_id,
        p_tutar,
        p_odeme_turu
    );

    -- 4. İşlemleri kalıcı hale getir
    COMMIT;

END;