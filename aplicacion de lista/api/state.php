<?php
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/config.php';

function fail($code, $message) {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $message]);
    exit;
}

$mysqli->query("CREATE TABLE IF NOT EXISTS app_meta (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    escuela VARCHAR(255) NOT NULL,
    docente VARCHAR(255) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)");

$mysqli->query("CREATE TABLE IF NOT EXISTS app_config (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    grupo_activo_id VARCHAR(64) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)");

$mysqli->query("CREATE TABLE IF NOT EXISTS grupos (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    hora_inicio CHAR(5) NOT NULL,
    hora_fin CHAR(5) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)");

$mysqli->query("CREATE TABLE IF NOT EXISTS alumnos (
    id VARCHAR(80) NOT NULL PRIMARY KEY,
    grupo_id VARCHAR(64) NOT NULL,
    nombre VARCHAR(255) NOT NULL,
    codigo VARCHAR(120) NOT NULL UNIQUE,
    estado VARCHAR(20) NOT NULL DEFAULT 'ausente',
    justificacion TEXT NULL,
    ultimo_registro VARCHAR(60) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_alumnos_grupo (grupo_id),
    CONSTRAINT fk_alumnos_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE
)");

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $metaRes = $mysqli->query("SELECT escuela, docente FROM app_meta WHERE id = 1 LIMIT 1");
    if (!$metaRes) fail(500, 'No se pudo leer meta');

    $cfgRes = $mysqli->query("SELECT grupo_activo_id FROM app_config WHERE id = 1 LIMIT 1");
    if (!$cfgRes) fail(500, 'No se pudo leer config');

    $grRes = $mysqli->query("SELECT id, nombre, hora_inicio, hora_fin FROM grupos ORDER BY nombre ASC");
    if (!$grRes) fail(500, 'No se pudo leer grupos');

    $alRes = $mysqli->query("SELECT id, grupo_id, nombre, codigo, estado, justificacion, ultimo_registro FROM alumnos ORDER BY nombre ASC");
    if (!$alRes) fail(500, 'No se pudo leer alumnos');

    $metaRow = $metaRes->fetch_assoc();
    $cfgRow = $cfgRes->fetch_assoc();

    if (!$metaRow) {
        echo json_encode(['ok' => true, 'data' => null]);
        exit;
    }

    $grupos = [];
    $gruposById = [];

    while ($g = $grRes->fetch_assoc()) {
        $item = [
            'id' => $g['id'],
            'nombre' => $g['nombre'],
            'horario' => [
                'inicio' => $g['hora_inicio'],
                'fin' => $g['hora_fin']
            ],
            'alumnos' => []
        ];
        $gruposById[$g['id']] = count($grupos);
        $grupos[] = $item;
    }

    while ($a = $alRes->fetch_assoc()) {
        $gid = $a['grupo_id'];
        if (!array_key_exists($gid, $gruposById)) continue;

        $idx = $gruposById[$gid];
        $grupos[$idx]['alumnos'][] = [
            'id' => $a['id'],
            'nombre' => $a['nombre'],
            'codigo' => $a['codigo'],
            'estado' => $a['estado'],
            'justificacion' => $a['justificacion'] ?? '',
            'ultimoRegistro' => $a['ultimo_registro'] ?? ''
        ];
    }

    if (count($grupos) === 0) {
        echo json_encode(['ok' => true, 'data' => null]);
        exit;
    }

    $activo = $cfgRow ? $cfgRow['grupo_activo_id'] : $grupos[0]['id'];

    $data = [
        'meta' => [
            'escuela' => $metaRow['escuela'],
            'docente' => $metaRow['docente']
        ],
        'grupoActivoId' => $activo,
        'grupos' => $grupos
    ];

    echo json_encode(['ok' => true, 'data' => $data]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $decoded = json_decode($raw, true);

    if (!is_array($decoded)) {
        fail(400, 'JSON invalido');
    }

    $meta = $decoded['meta'] ?? null;
    $grupos = $decoded['grupos'] ?? null;
    $grupoActivoId = $decoded['grupoActivoId'] ?? null;

    if (!is_array($meta) || !is_array($grupos) || count($grupos) === 0 || !is_string($grupoActivoId)) {
        fail(400, 'Estructura de estado invalida');
    }

    $escuela = trim((string)($meta['escuela'] ?? ''));
    $docente = trim((string)($meta['docente'] ?? ''));
    if ($escuela === '' || $docente === '') {
        fail(400, 'Meta incompleta');
    }

    $mysqli->begin_transaction();

    try {
        $stmtMeta = $mysqli->prepare("INSERT INTO app_meta (id, escuela, docente) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE escuela = VALUES(escuela), docente = VALUES(docente)");
        if (!$stmtMeta) throw new Exception('Error preparando meta');
        $stmtMeta->bind_param('ss', $escuela, $docente);
        if (!$stmtMeta->execute()) throw new Exception('Error guardando meta');
        $stmtMeta->close();

        $seenGroups = [];
        $stmtUpsertGroup = $mysqli->prepare("INSERT INTO grupos (id, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), hora_inicio = VALUES(hora_inicio), hora_fin = VALUES(hora_fin)");
        if (!$stmtUpsertGroup) throw new Exception('Error preparando grupos');

        $stmtDeleteGroup = $mysqli->prepare("DELETE FROM grupos WHERE id = ?");
        if (!$stmtDeleteGroup) throw new Exception('Error preparando borrado grupo');

        $stmtDeleteAlumnosGrupo = $mysqli->prepare("DELETE FROM alumnos WHERE grupo_id = ?");
        if (!$stmtDeleteAlumnosGrupo) throw new Exception('Error preparando borrado alumnos');

        $stmtInsertAlumno = $mysqli->prepare("INSERT INTO alumnos (id, grupo_id, nombre, codigo, estado, justificacion, ultimo_registro) VALUES (?, ?, ?, ?, ?, ?, ?)");
        if (!$stmtInsertAlumno) throw new Exception('Error preparando insercion alumnos');

        $stmtGroupsDb = $mysqli->query("SELECT id FROM grupos");
        if (!$stmtGroupsDb) throw new Exception('Error leyendo grupos previos');

        $groupsDb = [];
        while ($row = $stmtGroupsDb->fetch_assoc()) {
            $groupsDb[] = $row['id'];
        }

        foreach ($grupos as $g) {
            $gid = trim((string)($g['id'] ?? ''));
            $nombre = trim((string)($g['nombre'] ?? ''));
            $inicio = trim((string)($g['horario']['inicio'] ?? ''));
            $fin = trim((string)($g['horario']['fin'] ?? ''));
            $alumnos = is_array($g['alumnos'] ?? null) ? $g['alumnos'] : [];

            if ($gid === '' || $nombre === '' || $inicio === '' || $fin === '') {
                throw new Exception('Grupo invalido');
            }

            $seenGroups[$gid] = true;

            $stmtUpsertGroup->bind_param('ssss', $gid, $nombre, $inicio, $fin);
            if (!$stmtUpsertGroup->execute()) throw new Exception('Error guardando grupo');

            $stmtDeleteAlumnosGrupo->bind_param('s', $gid);
            if (!$stmtDeleteAlumnosGrupo->execute()) throw new Exception('Error limpiando alumnos de grupo');

            foreach ($alumnos as $a) {
                $aid = trim((string)($a['id'] ?? ''));
                $anombre = trim((string)($a['nombre'] ?? ''));
                $acodigo = trim((string)($a['codigo'] ?? ''));
                $aestado = trim((string)($a['estado'] ?? 'ausente'));
                $ajust = (string)($a['justificacion'] ?? '');
                $areg = (string)($a['ultimoRegistro'] ?? '');

                if ($aid === '' || $anombre === '' || $acodigo === '') {
                    throw new Exception('Alumno invalido');
                }

                if (!in_array($aestado, ['presente', 'ausente', 'justificado'], true)) {
                    $aestado = 'ausente';
                }

                $stmtInsertAlumno->bind_param('sssssss', $aid, $gid, $anombre, $acodigo, $aestado, $ajust, $areg);
                if (!$stmtInsertAlumno->execute()) throw new Exception('Error insertando alumno');
            }
        }

        foreach ($groupsDb as $gidDb) {
            if (isset($seenGroups[$gidDb])) continue;
            $stmtDeleteGroup->bind_param('s', $gidDb);
            if (!$stmtDeleteGroup->execute()) throw new Exception('Error borrando grupo sobrante');
        }

        if (!isset($seenGroups[$grupoActivoId])) {
            $grupoActivoId = array_key_first($seenGroups);
        }

        $stmtCfg = $mysqli->prepare("INSERT INTO app_config (id, grupo_activo_id) VALUES (1, ?) ON DUPLICATE KEY UPDATE grupo_activo_id = VALUES(grupo_activo_id)");
        if (!$stmtCfg) throw new Exception('Error preparando config');
        $stmtCfg->bind_param('s', $grupoActivoId);
        if (!$stmtCfg->execute()) throw new Exception('Error guardando config');
        $stmtCfg->close();

        $stmtUpsertGroup->close();
        $stmtDeleteGroup->close();
        $stmtDeleteAlumnosGrupo->close();
        $stmtInsertAlumno->close();

        $mysqli->commit();
        echo json_encode(['ok' => true]);
        exit;
    } catch (Throwable $e) {
        $mysqli->rollback();
        fail(500, 'No se pudo guardar estado normalizado');
    }
}

fail(405, 'Metodo no permitido');
?>
