<?php
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/config.php';

$mysqli->query("CREATE TABLE IF NOT EXISTS asistencias (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fecha DATE NOT NULL,
  grupo_id VARCHAR(64) NOT NULL,
  alumno_id VARCHAR(80) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  codigo VARCHAR(120) NOT NULL,
  estado VARCHAR(20) NOT NULL,
  justificacion TEXT NULL,
  registrado_en VARCHAR(60) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_asistencia (fecha, grupo_id, alumno_id),
  INDEX idx_asis_grupo_fecha (grupo_id, fecha)
)");

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  $fecha = trim((string)($_GET['fecha'] ?? ''));
  $grupoId = trim((string)($_GET['grupoId'] ?? ''));
  $codigo = trim((string)($_GET['codigo'] ?? ''));
  $resumen = trim((string)($_GET['resumen'] ?? ''));

  if ($grupoId === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'grupoId es obligatorio']);
    exit;
  }

  if ($resumen === '1' && $codigo !== '') {
    $stmt = $mysqli->prepare("SELECT estado, COUNT(*) AS total FROM asistencias WHERE grupo_id = ? AND codigo = ? GROUP BY estado");
    if (!$stmt) {
      http_response_code(500);
      echo json_encode(['ok' => false, 'error' => 'Error preparando resumen']);
      exit;
    }

    $stmt->bind_param('ss', $grupoId, $codigo);
    $stmt->execute();
    $res = $stmt->get_result();

    $out = ['presentes' => 0, 'faltas' => 0, 'justificados' => 0];
    while ($r = $res->fetch_assoc()) {
      if ($r['estado'] === 'presente') $out['presentes'] = (int)$r['total'];
      if ($r['estado'] === 'ausente') $out['faltas'] = (int)$r['total'];
      if ($r['estado'] === 'justificado') $out['justificados'] = (int)$r['total'];
    }
    $stmt->close();

    echo json_encode(['ok' => true, 'data' => $out]);
    exit;
  }

  if ($fecha === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'fecha y grupoId son obligatorios']);
    exit;
  }

  $stmt = $mysqli->prepare("SELECT alumno_id, nombre, codigo, estado, justificacion, registrado_en FROM asistencias WHERE fecha = ? AND grupo_id = ? ORDER BY nombre ASC");
  if (!$stmt) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error preparando consulta']);
    exit;
  }

  $stmt->bind_param('ss', $fecha, $grupoId);
  $stmt->execute();
  $res = $stmt->get_result();

  $rows = [];
  while ($r = $res->fetch_assoc()) {
    $rows[] = [
      'alumno_id' => $r['alumno_id'],
      'nombre' => $r['nombre'],
      'codigo' => $r['codigo'],
      'estado' => $r['estado'],
      'justificacion' => $r['justificacion'] ?? '',
      'registrado_en' => $r['registrado_en'] ?? ''
    ];
  }
  $stmt->close();

  echo json_encode(['ok' => true, 'data' => $rows]);
  exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $raw = file_get_contents('php://input');
  $data = json_decode($raw, true);

  $fecha = trim((string)($data['fecha'] ?? ''));
  $grupoId = trim((string)($data['grupoId'] ?? ''));
  $alumnos = $data['alumnos'] ?? null;

  if ($fecha === '' || $grupoId === '' || !is_array($alumnos)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Payload invalido']);
    exit;
  }

  $stmt = $mysqli->prepare("INSERT INTO asistencias (fecha, grupo_id, alumno_id, nombre, codigo, estado, justificacion, registrado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      nombre = VALUES(nombre),
      codigo = VALUES(codigo),
      estado = VALUES(estado),
      justificacion = VALUES(justificacion),
      registrado_en = VALUES(registrado_en)");

  if (!$stmt) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error preparando insercion']);
    exit;
  }

  foreach ($alumnos as $a) {
    $aid = trim((string)($a['id'] ?? ''));
    $nombre = trim((string)($a['nombre'] ?? ''));
    $codigo = trim((string)($a['codigo'] ?? ''));
    $estado = trim((string)($a['estado'] ?? 'ausente'));
    $just = (string)($a['justificacion'] ?? '');
    $reg = (string)($a['ultimoRegistro'] ?? '');

    if ($aid === '' || $nombre === '' || $codigo === '') continue;
    if (!in_array($estado, ['presente', 'ausente', 'justificado'], true)) $estado = 'ausente';

    $stmt->bind_param('ssssssss', $fecha, $grupoId, $aid, $nombre, $codigo, $estado, $just, $reg);
    $stmt->execute();
  }

  $stmt->close();
  echo json_encode(['ok' => true]);
  exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Metodo no permitido']);
?>
