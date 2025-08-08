<?php
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET');
header('Access-Control-Allow-Headers: Content-Type');

// Função para verificar se um diretório é válido (contém foto)
function diretorioValido($dir) {
    return file_exists("$dir/1.jpg");
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $personName = $_POST['personName'];
    $imageData = $_POST['imageData'];
    $photoNumber = $_POST['photoNumber'];
    
    // Remove o cabeçalho da string base64
    $imageData = str_replace('data:image/jpeg;base64,', '', $imageData);
    $imageData = base64_decode($imageData);
    
    // Criar diretório se não existir
    $dir = "assets/lib/face-api/labels/$personName";
    if (!file_exists($dir)) {
        mkdir($dir, 0777, true);
    }
    
    // Salvar imagem
    $filename = "$dir/$photoNumber.jpg";
    if (file_put_contents($filename, $imageData)) {
        echo json_encode(['success' => true]);
    } else {
        http_response_code(500);
        echo json_encode(['error' => 'Erro ao salvar imagem']);
    }
} else if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // Listar pessoas cadastradas
    $labelsDir = "assets/lib/face-api/labels";
    
    if (!file_exists($labelsDir)) {
        mkdir($labelsDir, 0777, true);
    }
    
    $pessoas = [];
    $diretorios = scandir($labelsDir);
    
    foreach ($diretorios as $dir) {
        if ($dir != "." && $dir != ".." && is_dir("$labelsDir/$dir")) {
            if (diretorioValido("$labelsDir/$dir")) {
                $pessoas[] = $dir;
            }
        }
    }
    
    echo json_encode($pessoas);
}

