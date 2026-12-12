
-- EXPLAIN 1
EXPLAIN SELECT * FROM rezervasyon
WHERE giris_tarihi>= '2026-06-01' AND cikis_tarihi <= '2026-06-30';

-- EXPLAIN 2
EXPLAIN SELECT * FROM konaklama 
WHERE oda_no = 305;

-- EXPLAIN 3
EXPLAIN SELECT * FROM misafir
WHERE email = 'misafir1@test.com';

-- SÜREYİ ÖLÇ
SET profiling = 1;

SELECT * FROM rezervasyon
WHERE giris_tarihi>= '2026-06-01' AND cikis_tarihi <= '2026-06-30';

SELECT * FROM konaklama 
WHERE oda_no = 305;

SELECT * FROM misafir
WHERE email = 'misafir1@test.com';

-- SÜREYİ GÖR
SHOW PROFILES;


-- INDEX OLUŞTURMA

CREATE INDEX idx_rezervasyon_tarih ON rezervasyon (giris_tarihi, cikis_tarihi);
CREATE INDEX idx_konaklama_oda_no ON konaklama (oda_no);
CREATE INDEX idx_misafir_email ON misafir (email);


-- TEKRARDAN TEST
EXPLAIN SELECT * FROM rezervasyon
WHERE giris_tarihi >= '2026-06-01' AND cikis_tarihi <= '2026-06-30';

EXPLAIN SELECT * FROM konaklama
WHERE oda_no = 305;

EXPLAIN SELECT * FROM misafir
WHERE email = 'misafir1@test.com';

SET profiling = 1;

SELECT * FROM rezervasyon
WHERE giris_tarihi >= '2026-06-01' AND cikis_tarihi <= '2026-06-30';

SELECT * FROM konaklama
WHERE oda_no = 305;

SELECT * FROM misafir
WHERE email = 'misafir25@test.com';

SHOW PROFILES;