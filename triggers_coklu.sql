CREATE TRIGGER cakisanengelleme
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

    IF NEW.durum = TRUE THEN

        -- İlgili otelin oda sayısı
        SELECT COUNT(*)
        INTO toplam_oda
        FROM oda
        WHERE otel_id = NEW.otel_id
          AND tip_adi = NEW.oda_tipi;

        IF toplam_oda = 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Bu otelde secilen oda tipinde oda bulunmamaktadir!';

        END IF;

        -- Tarih aralığındaki doluluk kontrolü
        SELECT COUNT(*)
        INTO tasma_sayisi

        FROM (
            SELECT gunler.kontrol_tarihi

            FROM (
                SELECT NEW.giris_tarihi AS kontrol_tarihi

                UNION

                SELECT r.giris_tarihi
                FROM rezervasyon r
                WHERE r.otel_id = NEW.otel_id
                  AND r.oda_tipi = NEW.oda_tipi
                  AND r.durum = TRUE
                  AND r.giris_tarihi >= NEW.giris_tarihi
                  AND r.giris_tarihi < NEW.cikis_tarihi

            ) AS gunler

            WHERE (
                SELECT COUNT(*)
                FROM rezervasyon r2
                WHERE r2.otel_id = NEW.otel_id
                  AND r2.oda_tipi = NEW.oda_tipi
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

END;

CREATE TRIGGER rezervasyon_kontrol_update
BEFORE UPDATE ON rezervasyon
FOR EACH ROW

BEGIN

    DECLARE toplam_oda INT DEFAULT 0;
    DECLARE tasma_sayisi INT DEFAULT 0;

    -- Rezervasyon başka otele aktarılamaz
    IF NEW.otel_id <> OLD.otel_id THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Rezervasyon baska bir otele aktarilamaz!';

    END IF;

    -- Tarih kontrolü
    IF NEW.giris_tarihi IS NULL
       OR NEW.cikis_tarihi IS NULL
       OR NEW.giris_tarihi >= NEW.cikis_tarihi THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Giris tarihi cikis tarihinden once olmalidir!';

    END IF;

    IF NEW.durum = TRUE THEN

        SELECT COUNT(*)
        INTO toplam_oda
        FROM oda
        WHERE otel_id = NEW.otel_id
          AND tip_adi = NEW.oda_tipi;

        IF toplam_oda = 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Bu otelde secilen oda tipinde oda bulunmamaktadir!';

        END IF;

        SELECT COUNT(*)
        INTO tasma_sayisi

        FROM (
            SELECT gunler.kontrol_tarihi

            FROM (
                SELECT NEW.giris_tarihi AS kontrol_tarihi

                UNION

                SELECT r.giris_tarihi
                FROM rezervasyon r
                WHERE r.otel_id = NEW.otel_id
                  AND r.oda_tipi = NEW.oda_tipi
                  AND r.durum = TRUE
                  AND r.rezervasyon_id <> OLD.rezervasyon_id
                  AND r.giris_tarihi >= NEW.giris_tarihi
                  AND r.giris_tarihi < NEW.cikis_tarihi

            ) AS gunler

            WHERE (
                SELECT COUNT(*)
                FROM rezervasyon r2
                WHERE r2.otel_id = NEW.otel_id
                  AND r2.oda_tipi = NEW.oda_tipi
                  AND r2.durum = TRUE
                  AND r2.rezervasyon_id <> OLD.rezervasyon_id
                  AND r2.giris_tarihi <= gunler.kontrol_tarihi
                  AND r2.cikis_tarihi > gunler.kontrol_tarihi

            ) >= toplam_oda

        ) AS kapasite_asimi;

        IF tasma_sayisi > 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Guncelleme sonucunda oda kapasitesi asiliyor!';

        END IF;

    END IF;

END;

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

    -- Yeni konaklama kaydı açık olmalı
    IF NEW.gercek_cikis IS NOT NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Yeni konaklama kaydi check-out tarihiyle olusturulamaz!';

    END IF;

    -- Rezervasyon, otel ve oda kontrolü
    SELECT COUNT(*)
    INTO uygunluk

    FROM rezervasyon r

    INNER JOIN oda o
        ON o.otel_id = r.otel_id
       AND o.otel_id = NEW.otel_id
       AND o.oda_no = NEW.oda_no

    WHERE r.rezervasyon_id = NEW.rezervasyon_id
      AND r.otel_id = NEW.otel_id
      AND r.durum = TRUE
      AND r.oda_tipi = o.tip_adi
      AND o.durum = 'Boş'
      AND NEW.gercek_giris >= r.giris_tarihi
      AND NEW.gercek_giris < r.cikis_tarihi;

    IF uygunluk = 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Check-in icin rezervasyon veya oda uygun degil!';

    END IF;

    -- Personel aynı otele mi ait?
    IF NEW.personel_id IS NOT NULL THEN

        IF NOT EXISTS (
            SELECT 1
            FROM personel p
            WHERE p.personel_id = NEW.personel_id
              AND p.otel_id = NEW.otel_id
        ) THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Personel bu otelde gorevli degil!';

        END IF;

    END IF;

END;

CREATE TRIGGER checkin_oda_durumu
AFTER INSERT ON konaklama
FOR EACH ROW

BEGIN

    UPDATE oda
    SET durum = 'Dolu'
    WHERE otel_id = NEW.otel_id
      AND oda_no = NEW.oda_no;

END;

CREATE TRIGGER checkout_kontrol
BEFORE UPDATE ON konaklama
FOR EACH ROW

BEGIN

    IF OLD.gercek_cikis IS NULL
       AND NEW.gercek_cikis IS NOT NULL THEN

        IF NEW.gercek_giris IS NULL
           OR NEW.gercek_cikis < NEW.gercek_giris THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Check-out tarihi gecersiz!';

        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM oda o
            WHERE o.otel_id = NEW.otel_id
              AND o.oda_no = NEW.oda_no
              AND o.durum = 'Dolu'
        ) THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
            'Oda check-out icin uygun durumda degil!';

        END IF;

    END IF;

END;

CREATE TRIGGER checkout_oda_durumu
AFTER UPDATE ON konaklama
FOR EACH ROW

BEGIN

    IF OLD.gercek_cikis IS NULL
       AND NEW.gercek_cikis IS NOT NULL THEN

        UPDATE oda
        SET durum = 'Temizlikte'
        WHERE otel_id = NEW.otel_id
          AND oda_no = NEW.oda_no;

    END IF;

END;

CREATE TRIGGER log_rezervasyon_insert
AFTER INSERT ON rezervasyon
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    VALUES
    (NEW.otel_id, 'rezervasyon', 'INSERT', NOW());

END;

CREATE TRIGGER log_rezervasyon_update
AFTER UPDATE ON rezervasyon
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    VALUES
    (NEW.otel_id, 'rezervasyon', 'UPDATE', NOW());

END;

CREATE TRIGGER log_rezervasyon_delete
AFTER DELETE ON rezervasyon
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    VALUES
    (OLD.otel_id, 'rezervasyon', 'DELETE', NOW());

END;

CREATE TRIGGER log_odeme_insert
AFTER INSERT ON odeme
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    SELECT
        k.otel_id,
        'odeme',
        'INSERT',
        NOW()

    FROM konaklama k

    WHERE k.konaklama_id = NEW.konaklama_id;

END;

CREATE TRIGGER log_odeme_update
AFTER UPDATE ON odeme
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    SELECT
        k.otel_id,
        'odeme',
        'UPDATE',
        NOW()

    FROM konaklama k

    WHERE k.konaklama_id = NEW.konaklama_id;

END;

CREATE TRIGGER log_odeme_delete
AFTER DELETE ON odeme
FOR EACH ROW

BEGIN

    INSERT INTO islem_log
    (otel_id, tablo_adi, islem, islem_tarihi)

    SELECT
        k.otel_id,
        'odeme',
        'DELETE',
        NOW()

    FROM konaklama k

    WHERE k.konaklama_id = OLD.konaklama_id;

END;