<?php
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/config.php';

$mysqli->query("CREATE TABLE IF NOT EXISTS docentes_login (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(60) NOT NULL UNIQUE,
  clave VARCHAR(120) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)");

$mysqli->query("INSERT INTO docentes_login (usuario, clave, nombre)
  VALUES ('profe', '123456', 'Marialena Felix Armenta')
  ON DUPLICATE KEY UPDATE nombre = VALUES(nombre)");

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Metodo no permitido']);
  exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);

$usuario = trim((string)($data['usuario'] ?? ''));
$clave = trim((string)($data['clave'] ?? ''));

if ($usuario === '' || $clave === '') {
  http_response_code(400);
  echo json_encode(['ok' => false, 'error' => 'Credenciales vacias']);
  exit;
}

$stmt = $mysqli->prepare("SELECT nombre FROM docentes_login WHERE usuario = ? AND clave = ? LIMIT 1");
if (!$stmt) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'Error preparando login']);
  exit;
}

$stmt->bind_param('ss', $usuario, $clave);
$stmt->execute();
$res = $stmt->get_result();
$row = $res ? $res->fetch_assoc() : null;
$stmt->close();

if (!$row) {
  http_response_code(401);
  echo json_encode(['ok' => false, 'error' => 'Credenciales invalidas']);
  exit;
}

echo json_encode(['ok' => true, 'nombre' => $row['nombre']]);
?>
