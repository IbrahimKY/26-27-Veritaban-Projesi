# 26-27-Veritaban-Projesi
-Grup Üyeleri-
1. İbrahim Kaya (Takım Kaptanı) - 455151
2. Kaan Yıldırım - 455143

-Kullanılan Teknolojiler-
1. MySQL
2. Nodejs

### TABLOLAR (otel.sql)
Bu dosya sistemin tüm tablolarını oluşturur. Oteller, odalar, oda tipleri, sezon fiyatları, misafirler, rezervasyonlar, konaklamalar, ödemeler, ek hizmetler, temizlik kayıtları ve işlem logları ayrı tablolarda tutuluyor. Tablolar birbirine foreign key'lerle bağlı, böylece olmayan bir odaya rezervasyon yapmak ya da olmayan bir konaklamaya ödeme girmek mümkün değil. Negatif fiyat, sıfır kişilik rezervasyon veya çıkışı girişten önce olan konaklama gibi mantıksız veriler de CHECK kısıtlarıyla daha baştan engelleniyor.

### PROCEDURES (procedures.sql)
Sık kullanılan üç hesaplama hazır prosedürlere dönüştürüldü:

- **sp_BosOdalar:** Seçilen otel, oda tipi ve tarih aralığı için boş odaları listeler. Hem henüz gelmemiş rezervasyonları hem de şu an konaklayan misafirleri hesaba katar.
- **sp_KonaklamaToplamTutar:** Bir konaklamanın toplam borcunu hesaplar. Sezona denk gelen geceler sezon fiyatından, diğer geceler normal fiyattan hesaplanır; üzerine misafirin aldığı ek hizmetler eklenir.
- **sp_AylikRapor:** Bir otelin seçilen aydaki doluluk oranını ve o ay tahsil edilen toplam geliri gösterir.

Örnek kullanım:
    -CALL sp_BosOdalar(1, 'Standart', '2026-07-01', '2026-07-05');
    -CALL sp_KonaklamaToplamTutar(1, @toplam); SELECT @toplam;
    -CALL sp_AylikRapor(1, 2026, 7);

### TRIGGERLAR (triggers_coklu.sql)
Trigger'lar, belirli bir tabloya kayıt eklendiğinde ya da kayıt değiştirildiğinde otomatik çalışan kontrollerdir. Bu sayede kurallar uygulama koduna bırakılmıyor, doğrudan veritabanında uygulanıyor.

- **Çakışma kontrolü:** Yeni bir rezervasyon geldiğinde o tarihlerde ilgili oda tipinde boş oda kalıp kalmadığına bakılır. Yer yoksa rezervasyon reddedilir. Çıkış günü aynı odaya yeni misafir girebilir, bu çakışma sayılmaz.
- **Oda durumu:** Check-in yapılınca oda otomatik olarak "Dolu", check-out yapılınca "Temizlikte", temizlik tamamlanınca da tekrar "Boş" olur.
- **İşlem logu:** Rezervasyon ve ödeme tablolarındaki her ekleme, güncelleme ve silme işlemi, hangi otelde ve ne zaman yapıldığıyla birlikte islem_log tablosuna yazılır.
- **Ek kontroller:** Çakışan sezon fiyatı girilemez, kapasiteden fazla misafir kaydedilemez, rezervasyon başka bir otele taşınamaz, kapatılmış bir konaklama yeniden açılamaz.

### TRANSACTION (transactions.sql)

check_out_yap prosedürü check-out'u tek bir işlem olarak yapar: konaklamayı kapatır, ödemeyi kaydeder ve odayı "Temizlikte" durumuna getirir. Bu adımlardan herhangi biri başarısız olursa, örneğin ödeme tutarı eksikse ya da dekont numarası boşsa, işlemin tamamı geri alınır (ROLLBACK). Böylece "konaklama kapandı ama ödeme kaydedilmedi" gibi yarım kalmış bir durum oluşmaz. Check-out için kalan borcun tamamının ödenmesi gerekir.

Örnek kullanım:
    CALL check_out_yap(1, 'DK-001', 3700.00, 'Kredi Kartı');

### VIEW (view.sql)

View'lar, sık bakılan bilgileri hazır bir tablo gibi sunan kayıtlı sorgulardır.

- **BugununMisafirleri:** Bugün giriş ya da çıkış yapacak misafirleri, işlem türüyle birlikte (Giriş / Çıkış) listeler. Resepsiyonun günlük iş listesi gibi düşünülebilir.
- **OdaDurumu:** Her odanın şu anki durumunu (Boş, Dolu, Temizlikte) ve en son ne zaman temizlendiğini gösterir.

Örnek kullanım:
    -SELECT * FROM BugununMisafirleri;
    -SELECT * FROM OdaDurumu WHERE otel_id = 1;

### Index (indexes.sql)

Index, kitabın sonundaki dizin gibi çalışır: veritabanı aradığı kaydı bulmak için bütün tabloyu tek tek okumak yerine doğrudan o kayda gider. Ödevde istenen üç arama alanını (rezervasyon tarihleri, oda numarası, misafir e-postası) EXPLAIN ANALYZE ile index öncesi ve sonrası karşılaştırıldı.

- **Oda numarası ve e-posta:** Bunlar için ayrıca index eklemedik, çünkü MySQL bu sütunlar için zaten otomatik bir index oluşturuyor (oda numarası foreign key, e-posta UNIQUE olduğu için).
- **Rezervasyon tarihleri:** Otel, oda tipi ve tarihleri birlikte kapsayan bir index ekledik. Böylece tarih çakışması sorgusu daha az satır tarayarak sonuca ulaşıyor.
- **Ekstra:** Aylık doluluk ve gelir raporu daha hızlı çalışsın diye konaklama ve ödeme tarihlerine de index eklendi.
