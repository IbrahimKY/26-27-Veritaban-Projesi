SET FOREIGN_KEY_CHECKS = 0;

-- 1. Hiçbir bağımlılığı olmayan ana tablolar önce oluşturulur
CREATE TABLE otel (
    otel_id INT PRIMARY KEY AUTO_INCREMENT,
    otel_adi VARCHAR(100) NOT NULL,
    adres VARCHAR(255),
    telefon VARCHAR(20),
    email VARCHAR(100),
    manzara VARCHAR(150),
    aktif BOOLEAN DEFAULT TRUE
);

CREATE TABLE personel (
    personel_id INT PRIMARY KEY AUTO_INCREMENT,
    ad VARCHAR(50),
    soyad VARCHAR(50),
    gorev VARCHAR(50),
    ise_giris DATE,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
);

CREATE TABLE kullanici (
    giris_bilgileri VARCHAR(50) PRIMARY KEY,
    rol VARCHAR(50),
    iliskili_kisi VARCHAR(50)
);

CREATE TABLE misafir (
    ad VARCHAR(50),
    soyad VARCHAR(50),
    `TC/pasaport` VARCHAR(50) PRIMARY KEY,
    telefon VARCHAR(10),
    email VARCHAR(50) UNIQUE,
    dtarih DATE
);

CREATE TABLE ek_hizmet (
    hizmet_id INT PRIMARY KEY AUTO_INCREMENT,
    hizmet_adi VARCHAR(50) UNIQUE,
    birim_fiyat INT,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
);

CREATE TABLE islem_log (
    islem_id INT PRIMARY KEY AUTO_INCREMENT,
    tablo_adi VARCHAR(50),
    islem VARCHAR(50),
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    islem_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Diğer ara ve bağımlı tablolar sırayla gelir
CREATE TABLE sezon_fiyati (
    temel_fiyat INT PRIMARY KEY,
    tip_adi VARCHAR(50),
    kapasite INT,
    aciklama VARCHAR(50),
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id)
);

CREATE TABLE oda_tipi (
    tip_adi VARCHAR(50) PRIMARY KEY,
    kapasite INT,
    aciklama VARCHAR(50),
    temel_fiyat INT,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (temel_fiyat) REFERENCES sezon_fiyati(temel_fiyat)
);

-- (sezon_fiyati ve oda_tipi karşılıklı bağ için ALTER ile de bağlanabilir ama bu sıra kurtarır)
ALTER TABLE sezon_fiyati ADD FOREIGN KEY (tip_adi) REFERENCES oda_tipi(tip_adi);

-- 12.12.26 kaan yıldırım: oda tablosunun primary keyi artık birçok otelde aynı oda numarasına sahip oda olabileceği için otel_id+oda_no şeklinde composite bir yapıya çekilmiştir
CREATE TABLE oda (
    PRIMARY KEY (otel_id, oda_no),
    oda_no INT,
    tip_adi VARCHAR(50),
    durum INT,
    kat INT,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (tip_adi) REFERENCES oda_tipi(tip_adi)
);
--27.11.26 kaan yıldırım: oda tipi artık oda tablosundan fk olarak alınıyor, durum boolean rezervasyon aktifse true iptalse false
CREATE TABLE rezervasyon (
    rezervasyon_id INT PRIMARY KEY AUTO_INCREMENT,
    kisi_sayisi INT,
    misafir_adisoyadi VARCHAR(50),
    oda_tipi VARCHAR(50),
    olusturma_tarihi DATE,
    giris_tarihi DATE NOT NULL,
    cikis_tarihi DATE NOT NULL,
    durum BOOLEAN NOT NULL DEFAULT TRUE,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (oda_tipi) REFERENCES oda_tipi(tip_adi)
);
--27.11.26 kaan yıldırım: primary key artık rezervasyon_id ile aynı bu sayede fazladan id oluşturma ihtiyacı ortadan kalktı 
CREATE TABLE konaklama (
    rezervasyon_id INT PRIMARY KEY,
    personel_id INT,
    oda_no INT NOT NULL,
    gercek_giris DATE,
    gercek_cikis DATE,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (rezervasyon_id) REFERENCES rezervasyon(rezervasyon_id),
    FOREIGN KEY (personel_id) REFERENCES personel(personel_id),
    FOREIGN KEY (oda_no) REFERENCES oda(oda_no)
);

CREATE TABLE temizlik_kaydi (
    temizlik_id INT PRIMARY KEY AUTO_INCREMENT,
    personel_id INT,
    oda_no INT,
    durum BOOLEAN,
    tarih DATE,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (personel_id) REFERENCES personel(personel_id),
    FOREIGN KEY (oda_no) REFERENCES oda(oda_no)
);

-- Oda tablosundaki durum sütunu temizlik_kaydi'na bağlandığı için FK sonradan eklenir
ALTER TABLE oda ADD FOREIGN KEY (durum) REFERENCES temizlik_kaydi(temizlik_id);

CREATE TABLE odeme (
    dekont_no VARCHAR(50) PRIMARY KEY,
    tarih DATE,
    konaklama_id INT,
    tutar INT,
    odeme_turu VARCHAR(50),
    FOREIGN KEY (konaklama_id) REFERENCES konaklama(konaklama_id)
);

CREATE TABLE konaklama_hizmeti (
    kayit_id INT PRIMARY KEY AUTO_INCREMENT,
    konaklama_id INT,
    hizmet_adi VARCHAR(50),
    adet INT,
    tarih DATE,
    otel_id INT,
    FOREIGN KEY (otel_id) REFERENCES otel(otel_id),
    FOREIGN KEY (konaklama_id) REFERENCES konaklama(konaklama_id),
    FOREIGN KEY (hizmet_adi) REFERENCES ek_hizmet(hizmet_adi)
);

SET FOREIGN_KEY_CHECKS = 1;
