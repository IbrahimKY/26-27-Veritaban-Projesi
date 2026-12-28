DELIMITER //

DROP PROCEDURE IF EXISTS sp_SezonKontrol//

CREATE PROCEDURE sp_SezonKontrol(
    IN p_otel_id   INT,
    IN p_tip_adi   VARCHAR(50),
    IN p_baslangic DATE,
    IN p_bitis     DATE,
    IN p_haric_id  INT
)
BEGIN
    DECLARE v_kilit INT;

    IF p_baslangic IS NULL OR p_bitis IS NULL OR p_baslangic >= p_bitis THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Sezon tarih araligi gecersiz!';
    END IF;

    -- Aynı oda tipindeki eşzamanlı işlemleri sıraya almak için oda_tipi satırı kilitlenir.
    SELECT COUNT(*) INTO v_kilit
    FROM oda_tipi
    WHERE otel_id = p_otel_id AND tip_adi = p_tip_adi
    FOR UPDATE;

    IF v_kilit = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Oda tipi bulunamadi!';
    END IF;

    IF EXISTS (
        SELECT 1 FROM sezon_fiyati
        WHERE otel_id = p_otel_id
          AND tip_adi = p_tip_adi
          AND sezon_id <> COALESCE(p_haric_id, 0)
          AND p_baslangic < bitis_tarihi
          AND p_bitis > baslangic_tarihi
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ayni oda tipi icin sezon tarihleri cakismaktadir!';
    END IF;
END //

DROP PROCEDURE IF EXISTS sp_RezervasyonKontrol//

CREATE PROCEDURE sp_RezervasyonKontrol(
    IN p_otel_id     INT,
    IN p_oda_tipi    VARCHAR(50),
    IN p_kisi_sayisi INT,
    IN p_giris       DATE,
    IN p_cikis       DATE,
    IN p_durum       BOOLEAN,
    IN p_haric_id    INT
)
BEGIN
    DECLARE v_kapasite   INT;
    DECLARE v_toplam_oda INT;

    IF p_giris IS NULL OR p_cikis IS NULL OR p_giris >= p_cikis THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Giris tarihi cikis tarihinden once olmalidir!';
    END IF;

    IF p_durum THEN
        -- Kapasite kontrolü sırasında aynı oda tipine gelen eşzamanlı rezervasyonlar sıraya girer.
        SELECT MAX(kapasite) INTO v_kapasite
        FROM oda_tipi
        WHERE otel_id = p_otel_id AND tip_adi = p_oda_tipi
        FOR UPDATE;

        IF v_kapasite IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Oda tipi bulunamadi!';
        END IF;

        IF p_kisi_sayisi > v_kapasite THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Misafir sayisi oda kapasitesini asiyor!';
        END IF;

        SELECT COUNT(*) INTO v_toplam_oda
        FROM oda
        WHERE otel_id = p_otel_id AND tip_adi = p_oda_tipi;

        IF v_toplam_oda = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bu oda tipinde kayitli oda bulunmamaktadir!';
        END IF;

        IF fn_MaxKullanilanOda(p_otel_id, p_oda_tipi, p_giris, p_cikis, p_haric_id) >= v_toplam_oda THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Belirtilen tarihlerde yeterli oda bulunmamaktadir!';
        END IF;
    END IF;
END //

DROP PROCEDURE IF EXISTS sp_TemizlikTamamla//

CREATE PROCEDURE sp_TemizlikTamamla(
    IN p_otel_id INT,
    IN p_oda_no  INT,
    IN p_tarih   DATE
)
BEGIN
    IF p_tarih > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Temizlik tamamlanma tarihi gelecekte olamaz!';
    END IF;

    IF EXISTS (SELECT 1 FROM konaklama
               WHERE otel_id = p_otel_id AND oda_no = p_oda_no AND gercek_cikis IS NULL) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Konaklama devam ederken temizlik tamamlanamaz!';
    END IF;

    IF p_tarih < (SELECT MAX(gercek_cikis) FROM konaklama
                  WHERE otel_id = p_otel_id AND oda_no = p_oda_no) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Temizlik tarihi son check-out tarihinden once olamaz!';
    END IF;

    UPDATE oda SET durum = 'Boş'
    WHERE otel_id = p_otel_id AND oda_no = p_oda_no AND durum = 'Temizlikte';
END //

DROP TRIGGER IF EXISTS sezon_fiyati_cakisma_insert//

CREATE TRIGGER sezon_fiyati_cakisma_insert
BEFORE INSERT ON sezon_fiyati
FOR EACH ROW
    CALL sp_SezonKontrol(NEW.otel_id, NEW.tip_adi, NEW.baslangic_tarihi, NEW.bitis_tarihi, NULL)//

DROP TRIGGER IF EXISTS sezon_fiyati_cakisma_update//

CREATE TRIGGER sezon_fiyati_cakisma_update
BEFORE UPDATE ON sezon_fiyati
FOR EACH ROW
BEGIN
    IF NOT (NEW.otel_id <=> OLD.otel_id) OR NOT (NEW.tip_adi <=> OLD.tip_adi) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Sezonun otel ve oda tipi degistirilemez!';
    END IF;

    CALL sp_SezonKontrol(NEW.otel_id, NEW.tip_adi, NEW.baslangic_tarihi, NEW.bitis_tarihi, OLD.sezon_id);
END //

DROP TRIGGER IF EXISTS cakisanengelleme//

CREATE TRIGGER cakisanengelleme
BEFORE INSERT ON rezervasyon
FOR EACH ROW
    CALL sp_RezervasyonKontrol(NEW.otel_id, NEW.oda_tipi, NEW.kisi_sayisi,
                               NEW.giris_tarihi, NEW.cikis_tarihi, NEW.durum, NULL)//

DROP TRIGGER IF EXISTS rezervasyon_kontrol_update//

CREATE TRIGGER rezervasyon_kontrol_update
BEFORE UPDATE ON rezervasyon
FOR EACH ROW
BEGIN
    IF NOT (NEW.otel_id <=> OLD.otel_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rezervasyon baska bir otele aktarilamaz!';
    END IF;

    -- Check-in sonrası oda tipi değişirse fiziksel oda ile fiyatlandırma birbirinden kopar.
    IF NEW.oda_tipi <> OLD.oda_tipi
       AND EXISTS (SELECT 1 FROM konaklama WHERE rezervasyon_id = OLD.rezervasyon_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-in sonrasi rezervasyon oda tipi degistirilemez!';
    END IF;

    CALL sp_RezervasyonKontrol(NEW.otel_id, NEW.oda_tipi, NEW.kisi_sayisi,
                               NEW.giris_tarihi, NEW.cikis_tarihi, NEW.durum, OLD.rezervasyon_id);
END //

DROP TRIGGER IF EXISTS checkin_kontrol//

CREATE TRIGGER checkin_kontrol
BEFORE INSERT ON konaklama
FOR EACH ROW
BEGIN
    DECLARE v_oda_durumu VARCHAR(20);
    DECLARE v_oda_tipi   VARCHAR(50);
    DECLARE v_kilit      INT;
    DECLARE v_rez_sayisi INT;
    DECLARE v_rez_giris  DATE;
    DECLARE v_rez_cikis  DATE;
    DECLARE v_kisi       INT;
    DECLARE v_kapasite   INT;

    IF NEW.gercek_giris > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-in tarihi gelecekte olamaz!';
    END IF;

    IF NEW.gercek_cikis IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Yeni konaklama kaydi check-out tarihiyle olusturulamaz!';
    END IF;

    -- Oda satırı kilitlenir, böylece aynı odaya eşzamanlı iki check-in yapılamaz.
    SELECT MAX(durum), MAX(tip_adi) INTO v_oda_durumu, v_oda_tipi
    FROM oda
    WHERE otel_id = NEW.otel_id AND oda_no = NEW.oda_no
    FOR UPDATE;

    IF v_oda_durumu IS NULL OR v_oda_durumu <> 'Boş' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Oda bulunamadi veya check-in icin uygun durumda degil!';
    END IF;

    -- Rezervasyon kontrolleriyle aynı oda tipi kilidi alınır, böylece kapasite eşzamanlı aşılamaz.
    SELECT COUNT(*) INTO v_kilit
    FROM oda_tipi
    WHERE otel_id = NEW.otel_id AND tip_adi = v_oda_tipi
    FOR UPDATE;

    SELECT COUNT(*), MAX(r.giris_tarihi), MAX(r.cikis_tarihi), MAX(r.kisi_sayisi), MAX(ot.kapasite)
    INTO v_rez_sayisi, v_rez_giris, v_rez_cikis, v_kisi, v_kapasite
    FROM rezervasyon r
    JOIN oda_tipi ot ON ot.otel_id = r.otel_id AND ot.tip_adi = r.oda_tipi
    WHERE r.rezervasyon_id = NEW.rezervasyon_id
      AND r.otel_id = NEW.otel_id
      AND r.oda_tipi = v_oda_tipi
      AND r.durum = TRUE;

    IF v_rez_sayisi = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Gecerli rezervasyon veya oda tipi eslesmesi bulunamadi!';
    END IF;

    IF NEW.gercek_giris < v_rez_giris OR NEW.gercek_giris >= v_rez_cikis THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-in tarihi rezervasyon tarih araliginda degil!';
    END IF;

    IF v_kisi > v_kapasite THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Misafir sayisi oda kapasitesini asiyor!';
    END IF;

    -- Aynı odada açık veya giriş tarihiyle çakışan başka konaklama olmamalıdır.
    IF EXISTS (SELECT 1 FROM konaklama
               WHERE otel_id = NEW.otel_id
                 AND oda_no = NEW.oda_no
                 AND COALESCE(gercek_cikis, '9999-12-31') > NEW.gercek_giris) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bu odada cakisan baska bir konaklama bulunuyor!';
    END IF;
END //

DROP TRIGGER IF EXISTS checkin_oda_durumu//

CREATE TRIGGER checkin_oda_durumu
AFTER INSERT ON konaklama
FOR EACH ROW
    UPDATE oda SET durum = 'Dolu'
    WHERE otel_id = NEW.otel_id AND oda_no = NEW.oda_no//

DROP TRIGGER IF EXISTS checkout_kontrol//

CREATE TRIGGER checkout_kontrol
BEFORE UPDATE ON konaklama
FOR EACH ROW
BEGIN
    DECLARE v_oda_dolu INT;

    IF NOT (NEW.rezervasyon_id <=> OLD.rezervasyon_id) OR NOT (NEW.otel_id <=> OLD.otel_id)
       OR NOT (NEW.oda_no <=> OLD.oda_no) OR NOT (NEW.gercek_giris <=> OLD.gercek_giris) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Konaklama kimligi, oda ve giris bilgileri degistirilemez!';
    END IF;

    IF OLD.gercek_cikis IS NOT NULL AND NOT (NEW.gercek_cikis <=> OLD.gercek_cikis) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kapatilmis konaklama tekrar acilamaz!';
    END IF;

    IF OLD.gercek_cikis IS NULL AND NEW.gercek_cikis IS NOT NULL THEN
        IF NEW.gercek_cikis <= NEW.gercek_giris THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-out tarihi giris tarihinden sonra olmalidir!';
        END IF;

        IF NEW.gercek_cikis > CURDATE() THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Gercek check-out tarihi gelecekte olamaz!';
        END IF;

        SELECT COUNT(*) INTO v_oda_dolu
        FROM oda
        WHERE otel_id = NEW.otel_id AND oda_no = NEW.oda_no AND durum = 'Dolu'
        FOR UPDATE;

        IF v_oda_dolu = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Oda check-out icin Dolu durumunda olmalidir!';
        END IF;
    END IF;
END //

DROP TRIGGER IF EXISTS checkout_oda_durumu//

CREATE TRIGGER checkout_oda_durumu
AFTER UPDATE ON konaklama
FOR EACH ROW
    UPDATE oda SET durum = 'Temizlikte'
    WHERE otel_id = NEW.otel_id AND oda_no = NEW.oda_no
      AND OLD.gercek_cikis IS NULL AND NEW.gercek_cikis IS NOT NULL//

DROP TRIGGER IF EXISTS log_rezervasyon_insert//

CREATE TRIGGER log_rezervasyon_insert
AFTER INSERT ON rezervasyon
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem) VALUES (NEW.otel_id, 'rezervasyon', 'INSERT')//

DROP TRIGGER IF EXISTS log_rezervasyon_update//

CREATE TRIGGER log_rezervasyon_update
AFTER UPDATE ON rezervasyon
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem) VALUES (NEW.otel_id, 'rezervasyon', 'UPDATE')//

DROP TRIGGER IF EXISTS log_rezervasyon_delete//

CREATE TRIGGER log_rezervasyon_delete
AFTER DELETE ON rezervasyon
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem) VALUES (OLD.otel_id, 'rezervasyon', 'DELETE')//

DROP TRIGGER IF EXISTS log_odeme_insert//

-- Ödeme tablosunda otel_id olmadığı için otel, bağlı konaklamadan alınır.
CREATE TRIGGER log_odeme_insert
AFTER INSERT ON odeme
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem)
    SELECT otel_id, 'odeme', 'INSERT' FROM konaklama WHERE rezervasyon_id = NEW.konaklama_id//

DROP TRIGGER IF EXISTS log_odeme_update//

CREATE TRIGGER log_odeme_update
AFTER UPDATE ON odeme
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem)
    SELECT DISTINCT otel_id, 'odeme', 'UPDATE' FROM konaklama
    WHERE rezervasyon_id IN (OLD.konaklama_id, NEW.konaklama_id)//

DROP TRIGGER IF EXISTS log_odeme_delete//

CREATE TRIGGER log_odeme_delete
AFTER DELETE ON odeme
FOR EACH ROW
    INSERT INTO islem_log (otel_id, tablo_adi, islem)
    SELECT otel_id, 'odeme', 'DELETE' FROM konaklama WHERE rezervasyon_id = OLD.konaklama_id//

DROP TRIGGER IF EXISTS temizlik_tamamlandi_insert//

CREATE TRIGGER temizlik_tamamlandi_insert
AFTER INSERT ON temizlik_kaydi
FOR EACH ROW
BEGIN
    IF NEW.durum THEN
        CALL sp_TemizlikTamamla(NEW.otel_id, NEW.oda_no, NEW.tarih);
    END IF;
END //

DROP TRIGGER IF EXISTS temizlik_tamamlandi_update//

CREATE TRIGGER temizlik_tamamlandi_update
AFTER UPDATE ON temizlik_kaydi
FOR EACH ROW
BEGIN
    IF OLD.durum AND NOT NEW.durum THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tamamlanmis temizlik kaydi geri alinamaz!';
    END IF;

    IF OLD.durum AND (NOT (NEW.otel_id <=> OLD.otel_id) OR NOT (NEW.oda_no <=> OLD.oda_no)
                      OR NOT (NEW.tarih <=> OLD.tarih)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tamamlanmis temizlik kaydinin oda ve tarihi degistirilemez!';
    END IF;

    -- Doğrulama yalnızca tamamlanma (FALSE -> TRUE) anında yapılır.
    IF NOT OLD.durum AND NEW.durum THEN
        CALL sp_TemizlikTamamla(NEW.otel_id, NEW.oda_no, NEW.tarih);
    END IF;
END //

DELIMITER ;
