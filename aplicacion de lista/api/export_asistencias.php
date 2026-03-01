<?php
require_once __DIR__ . '/config.php';

$fecha = trim((string)($_GET['fecha'] ?? ''));
$grupoId = trim((string)($_GET['grupoId'] ?? ''));
$format = trim((string)($_GET['format'] ?? 'csv'));

if ($fecha === '' || $grupoId === '') {
  http_response_code(400);
  echo 'Faltan parametros fecha y grupoId';
  exit;
}

$stmt = $mysqli->prepare("SELECT nombre, codigo, estado, justificacion, registrado_en FROM asistencias WHERE fecha = ? AND grupo_id = ? ORDER BY nombre ASC");
if (!$stmt) {
  http_response_code(500);
  echo 'Error preparando consulta';
  exit;
}
$stmt->bind_param('ss', $fecha, $grupoId);
$stmt->execute();
$res = $stmt->get_result();

$rows = [];
while ($r = $res->fetch_assoc()) $rows[] = $r;
$stmt->close();

if ($format === 'pdf') {
  header('Content-Type: text/html; charset=utf-8');
  echo '<!doctype html><html><head><meta charset="utf-8"><title>Reporte</title>';
  echo '<style>body{font-family:Arial,sans-serif}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;font-size:12px}th{background:#eee}</style>';
  echo '</head><body>';
  echo '<h2>Reporte de Asistencia</h2>';
  echo '<p>Fecha: '.htmlspecialchars($fecha).' | Grupo ID: '.htmlspecialchars($grupoId).'</p>';
  echo '<table><thead><tr><th>Alumno</th><th>Codigo</th><th>Estado</th><th>Justificacion</th><th>Registro</th></tr></thead><tbody>';
  foreach ($rows as $r) {
    echo '<tr>';
    echo '<td>'.htmlspecialchars($r['nombre']).'</td>';
    echo '<td>'.htmlspecialchars($r['codigo']).'</td>';
    echo '<td>'.htmlspecialchars($r['estado']).'</td>';
    echo '<td>'.htmlspecialchars($r['justificacion'] ?? '').'</td>';
    echo '<td>'.htmlspecialchars($r['registrado_en'] ?? '').'</td>';
    echo '</tr>';
  }
  echo '</tbody></table>';
  echo '<script>window.print();</script>';
  echo '</body></html>';
  exit;
}

header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="asistencia_'.$fecha.'_'.$grupoId.'.csv"');

$out = fopen('php://output', 'w');
fputcsv($out, ['Alumno', 'Codigo', 'Estado', 'Justificacion', 'Registro']);
foreach ($rows as $r) {
  fputcsv($out, [
    $r['nombre'],
    $r['codigo'],
    $r['estado'],
    $r['justificacion'] ?? '',
    $r['registrado_en'] ?? ''
  ]);
}
fclose($out);
?>
