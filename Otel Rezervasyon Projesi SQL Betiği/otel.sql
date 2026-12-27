CREATE TABLE otel (
    otel_id   INT PRIMARY KEY AUTO_INCREMENT,
    otel_adi  VARCHAR(100) NOT NULL,
    adres     VARCHAR(255),
    telefon   VARCHAR(20),
    email     VARCHAR(100),
    manzara   VARCHAR(150),
    aktif     BOOLEAN NOT NULL DEFAULT TRUE CHECK (aktif IN (0, 1))
) ENGINE = InnoDB;

CREATE TABLE personel (
    personel_id INT PRIMARY KEY AUTO_INCREMENT,
    ad          VARCHAR(50),
    soyad       VARCHAR(50),
    gorev       VARCHAR(50),
    ise_giris   DATE,
    otel_id     INT NOT NULL,
    UNIQUE KEY uq_personel_id_otel (personel_id, otel_id),
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
) ENGINE = InnoDB;

-- Personel kullanıcılarında iliskili_kisi personel_id'yi, misafirlerde tc_pasaport'u tutar.
CREATE TABLE kullanici (
    giris_bilgileri VARCHAR(50) PRIMARY KEY,
    sifre_hash      VARCHAR(100) NOT NULL,
    rol             VARCHAR(50) NOT NULL CHECK (rol IN ('misafir', 'resepsiyon', 'yonetici')),
    iliskili_kisi   VARCHAR(50) NOT NULL
) ENGINE = InnoDB;

CREATE TABLE misafir (
    ad          VARCHAR(50) NOT NULL,
    soyad       VARCHAR(50) NOT NULL,
    tc_pasaport VARCHAR(50) PRIMARY KEY,
    telefon     VARCHAR(20),
    email       VARCHAR(50) UNIQUE,
    dtarih      DATE
) ENGINE = InnoDB;

CREATE TABLE ek_hizmet (
    hizmet_id   INT PRIMARY KEY AUTO_INCREMENT,
    hizmet_adi  VARCHAR(50) NOT NULL,
    birim_fiyat DECIMAL(10,2) NOT NULL CHECK (birim_fiyat >= 0),
    otel_id     INT NOT NULL,
    UNIQUE (otel_id, hizmet_adi),
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
) ENGINE = InnoDB;

CREATE TABLE islem_log (
    islem_id     INT PRIMARY KEY AUTO_INCREMENT,
    tablo_adi    VARCHAR(50) NOT NULL,
    islem        VARCHAR(50) NOT NULL,
    otel_id      INT NOT NULL,
    islem_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
) ENGINE = InnoDB;

CREATE TABLE oda_tipi (
    tip_adi     VARCHAR(50) NOT NULL,
    kapasite    INT NOT NULL CHECK (kapasite > 0),
    aciklama    VARCHAR(50),
    temel_fiyat DECIMAL(10,2) NOT NULL CHECK (temel_fiyat >= 0),
    otel_id     INT NOT NULL,
    PRIMARY KEY (otel_id, tip_adi),
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
) ENGINE = InnoDB;

CREATE TABLE sezon_fiyati (
    sezon_id         INT PRIMARY KEY AUTO_INCREMENT,
    temel_fiyat      DECIMAL(10,2) NOT NULL CHECK (temel_fiyat >= 0),
    tip_adi          VARCHAR(50) NOT NULL,
    otel_id          INT NOT NULL,
    baslangic_tarihi DATE NOT NULL,
    bitis_tarihi     DATE NOT NULL,
    CHECK (baslangic_tarihi < bitis_tarihi),
    FOREIGN KEY (otel_id, tip_adi) REFERENCES oda_tipi(otel_id, tip_adi)
) ENGINE = InnoDB;

CREATE TABLE oda (
    oda_no  INT NOT NULL,
    tip_adi VARCHAR(50) NOT NULL,
    durum   VARCHAR(20) NOT NULL DEFAULT 'Boş' CHECK (durum IN ('Boş', 'Dolu', 'Temizlikte')),
    kat     INT,
    otel_id INT NOT NULL,
    PRIMARY KEY (otel_id, oda_no),
    FOREIGN KEY (otel_id, tip_adi) REFERENCES oda_tipi(otel_id, tip_adi)
) ENGINE = InnoDB;

CREATE TABLE rezervasyon (
    rezervasyon_id      INT PRIMARY KEY AUTO_INCREMENT,
    kisi_sayisi         INT NOT NULL CHECK (kisi_sayisi > 0),
    misafir_tc_pasaport VARCHAR(50) NOT NULL,
    oda_tipi            VARCHAR(50) NOT NULL,
    olusturma_tarihi    DATE,
    giris_tarihi        DATE NOT NULL,
    cikis_tarihi        DATE NOT NULL,
    durum               BOOLEAN NOT NULL DEFAULT TRUE CHECK (durum IN (0, 1)),
    otel_id             INT NOT NULL,
    CHECK (giris_tarihi < cikis_tarihi),
    UNIQUE KEY uq_rezervasyon_id_otel (rezervasyon_id, otel_id),
    FOREIGN KEY (misafir_tc_pasaport) REFERENCES misafir(tc_pasaport),
    FOREIGN KEY (otel_id, oda_tipi) REFERENCES oda_tipi(otel_id, tip_adi)
) ENGINE = InnoDB;

CREATE TABLE konaklama (
    rezervasyon_id INT PRIMARY KEY,
    personel_id    INT,
    oda_no         INT NOT NULL,
    gercek_giris   DATE NOT NULL,
    gercek_cikis   DATE,
    otel_id        INT NOT NULL,
    CHECK (gercek_cikis IS NULL OR gercek_cikis > gercek_giris),
    UNIQUE KEY uq_konaklama_id_otel (rezervasyon_id, otel_id),
    -- Composite FK'ler rezervasyon, personel ve odanın aynı otele ait olmasını garanti eder.
    FOREIGN KEY (rezervasyon_id, otel_id) REFERENCES rezervasyon(rezervasyon_id, otel_id),
    FOREIGN KEY (personel_id, otel_id) REFERENCES personel(personel_id, otel_id),
    FOREIGN KEY (otel_id, oda_no) REFERENCES oda(otel_id, oda_no)
) ENGINE = InnoDB;

CREATE TABLE temizlik_kaydi (
    temizlik_id INT PRIMARY KEY AUTO_INCREMENT,
    personel_id INT,
    oda_no      INT NOT NULL,
    durum       BOOLEAN NOT NULL DEFAULT FALSE CHECK (durum IN (0, 1)),
    tarih       DATE NOT NULL,
    otel_id     INT NOT NULL,
    FOREIGN KEY (personel_id, otel_id) REFERENCES personel(personel_id, otel_id),
    FOREIGN KEY (otel_id, oda_no) REFERENCES oda(otel_id, oda_no)
) ENGINE = InnoDB;

CREATE TABLE odeme (
    dekont_no    VARCHAR(50) PRIMARY KEY,
    tarih        DATE NOT NULL,
    konaklama_id INT NOT NULL,
    tutar        DECIMAL(12,2) NOT NULL CHECK (tutar > 0),
    odeme_turu   VARCHAR(50) NOT NULL,
    FOREIGN KEY (konaklama_id) REFERENCES konaklama(rezervasyon_id)
) ENGINE = InnoDB;

CREATE TABLE konaklama_hizmeti (
    kayit_id     INT PRIMARY KEY AUTO_INCREMENT,
    konaklama_id INT NOT NULL,
    hizmet_adi   VARCHAR(50) NOT NULL,
    adet         INT NOT NULL CHECK (adet > 0),
    tarih        DATE NOT NULL,
    otel_id      INT NOT NULL,
    FOREIGN KEY (konaklama_id, otel_id) REFERENCES konaklama(rezervasyon_id, otel_id),
    FOREIGN KEY (otel_id, hizmet_adi) REFERENCES ek_hizmet(otel_id, hizmet_adi)
) ENGINE = InnoDB;
