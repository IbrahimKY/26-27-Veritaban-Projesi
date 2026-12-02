
create Trigger cakisanengelleme
BEFORE INSERT ON rezervasyon
FOR EACH ROW

BEGIN

    DECLARE toplam_oda INT DEFAULT 0;
    DECLARE tasma_sayisi INT DEFAULT 0;

    -- Tarih kontrolü
    IF NEW.giris_tarihi IS NULL
       OR NEW.cikis_tarihi IS NULL
       OR NEW.giris_tarihi >= NEW.cikis_tarihi THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Giris tarihi cikis tarihinden once olmalidir!';

    END IF;

    -- Sadece aktif rezervasyonlar kontrol edilir
    IF NEW.durum = TRUE THEN

        -- Oda tipindeki toplam fiziksel oda sayısı
        SELECT COUNT(*)
        INTO toplam_oda
        FROM oda
        WHERE tip_adi = NEW.oda_tipi;

        IF toplam_oda = 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Bu oda tipinde tanimli oda bulunmamaktadir!';

        END IF;

        -- Yeni rezervasyon tarihleri boyunca doluluk kontrolü
        SELECT COUNT(*)
        INTO tasma_sayisi

        FROM (
            SELECT gunler.kontrol_tarihi

            FROM (
                SELECT NEW.giris_tarihi AS kontrol_tarihi

                UNION

                SELECT r.giris_tarihi
                FROM rezervasyon r
                WHERE r.oda_tipi = NEW.oda_tipi
                AND r.durum = TRUE
                AND r.giris_tarihi >= NEW.giris_tarihi
                AND r.giris_tarihi < NEW.cikis_tarihi

            ) AS gunler

            WHERE (
                SELECT COUNT(*)
                FROM rezervasyon r2
                WHERE r2.oda_tipi = NEW.oda_tipi
                AND r2.durum = TRUE
                AND r2.giris_tarihi <= gunler.kontrol_tarihi
                AND r2.cikis_tarihi > gunler.kontrol_tarihi

            ) >= toplam_oda

        ) AS kapasite_asimi;

        IF tasma_sayisi > 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Belirtilen tarihlerde yeterli oda bulunmamaktadir!';

        END IF;

    END IF;


    end;
 
CREATE TRIGGER checkin_kontrol
BEFORE INSERT ON konaklama
FOR EACH ROW

BEGIN

    DECLARE uygunluk INT DEFAULT 0;

    -- Gerçek giriş tarihi kontrolü
    IF NEW.gercek_giris IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Check-in tarihi bos olamaz!';

    END IF;

    -- Rezervasyon, oda tipi ve oda durumu kontrolü
    SELECT COUNT(*)
    INTO uygunluk

    FROM rezervasyon r

    JOIN oda o
        ON o.oda_no = NEW.oda_no

    WHERE r.rezervasyon_id = NEW.rezervasyon_id
      AND r.durum = TRUE
      AND o.durum = 'Boş'
      AND r.oda_tipi = o.tip_adi
      AND NEW.gercek_giris >= r.giris_tarihi
      AND NEW.gercek_giris < r.cikis_tarihi;

    IF uygunluk = 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Check-in icin rezervasyon veya oda uygun degil!';

    END IF;

END;

CREATE TRIGGER checkin_oda_durumu
AFTER INSERT ON konaklama
FOR EACH ROW

BEGIN

    UPDATE oda
    SET durum = 'Dolu'
    WHERE oda_no = NEW.oda_no;

END;

CREATE TRIGGER checkout_oda_durumu
AFTER UPDATE ON konaklama
FOR EACH ROW

BEGIN
    
    IF OLD.gercek_cikis IS NULL
       AND NEW.gercek_cikis IS NOT NULL THEN

        UPDATE oda
        SET durum = 'Temizlikte'
        WHERE oda_no = NEW.oda_no;

    END IF;

END;

CREATE TRIGGER log_rezervasyon_insert
AFTER INSERT ON rezervasyon
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('rezervasyon', 'INSERT', NOW());

END;

CREATE TRIGGER log_rezervasyon_update
AFTER UPDATE ON rezervasyon
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('rezervasyon', 'UPDATE', NOW());

END;

CREATE TRIGGER log_rezervasyon_delete
AFTER DELETE ON rezervasyon
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('rezervasyon', 'DELETE', NOW());

END;

CREATE TRIGGER log_odeme_insert
AFTER INSERT ON odeme
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('odeme', 'INSERT', NOW());

END;

CREATE TRIGGER log_odeme_update
AFTER UPDATE ON odeme
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('odeme', 'UPDATE', NOW());

END;

CREATE TRIGGER log_odeme_delete
AFTER DELETE ON odeme
FOR EACH ROW
BEGIN

    INSERT INTO islem_log
    (tablo_adi, islem, islem_tarihi)
    VALUES
    ('odeme', 'DELETE', NOW());

END;