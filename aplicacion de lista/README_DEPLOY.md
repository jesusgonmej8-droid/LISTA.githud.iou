# Deploy web (PHP + MySQL)

## 1) Requisitos
- Hosting con PHP 8+ y MySQL (cPanel o similar).
- Base de datos MySQL creada.

## 2) Archivos a subir
Sube estos archivos/carpetas al `public_html` (o raíz web):
- `pag-lista.html`
- `pag-lista.css`
- `pag-lista.js`
- `list-profesor.html`
- `list-profesor.css`
- carpeta `api/` completa

## 3) Crear base de datos
Importa `db_asistencia.sql` en phpMyAdmin del hosting.

## 4) Configurar conexión
Edita `api/config.php`:
- `$DB_HOST`
- `$DB_USER`
- `$DB_PASS`
- `$DB_NAME`

## 5) Probar URLs
- `https://TU-DOMINIO/pag-lista.html`
- `https://TU-DOMINIO/list-profesor.html`

## 6) Login profesora
Usuario inicial por defecto:
- usuario: `profe`
- clave: `123456`

Si en tu BD ya tienes otro usuario en `docentes_login`, usa ese.

## 7) Si algo falla
- Abre `https://TU-DOMINIO/api/state.php`
- Si devuelve JSON, la API está activa.
- Si da error, revisa `config.php` y credenciales MySQL.
