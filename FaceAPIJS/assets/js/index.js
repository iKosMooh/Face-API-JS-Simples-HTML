// Elementos do DOM
const cam = document.getElementById('cam');
const cameraSelect = document.getElementById('cameraSelect');
const startCameraButton = document.getElementById('startCamera');
const capturePhotoButton = document.getElementById('capturePhoto');
const personNameInput = document.getElementById('personName');
const captureCountSpan = document.getElementById('captureCount');
const personList = document.getElementById('personList');
const showLandmarksCheckbox = document.getElementById('showLandmarks');

// Variáveis globais
let currentStream = null;
let captureCount = 0;
let canvas = null;
let captureCanvas = document.createElement('canvas');
let labels = [];
let isProcessing = false;

// Carregar câmeras disponíveis
const loadCameras = async () => {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');
        
        videoDevices.forEach(device => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            option.text = device.label || `Câmera ${cameraSelect.length + 1}`;
            cameraSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Erro ao carregar câmeras:', error);
    }
};

// Iniciar vídeo
const startVideo = async () => {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
    }

    const deviceId = cameraSelect.value;
    const constraints = {
        video: deviceId ? { deviceId: { exact: deviceId } } : true
    };

    try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        cam.srcObject = stream;
        currentStream = stream;
    } catch (error) {
        console.error('Erro ao iniciar câmera:', error);
    }
};

// Capturar foto
const capturePhoto = async () => {
    const personName = personNameInput.value.trim();
    if (!personName) {
        alert('Por favor, insira o nome da pessoa');
        return;
    }

    try {
        // Configurar canvas para captura
        captureCanvas.width = cam.videoWidth;
        captureCanvas.height = cam.videoHeight;
        captureCanvas.getContext('2d').drawImage(cam, 0, 0);

        // Detectar face na imagem capturada
        const detection = await faceapi
            .detectSingleFace(captureCanvas)
            .withFaceLandmarks()
            .withFaceDescriptor();

        if (!detection) {
            alert('Nenhum rosto detectado. Por favor, tente novamente.');
            return;
        }
        
        // Preparar dados para envio
        const imageData = captureCanvas.toDataURL('image/jpeg');
        const formData = new URLSearchParams();
        formData.append('personName', personName);
        formData.append('imageData', imageData);
        formData.append('photoNumber', 1); // Sempre salva como foto 1

        // Enviar a imagem para o servidor PHP
        const response = await fetch('save-face.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: formData
        });

        if (response.ok) {
            // Limpar campo e atualizar lista
            personNameInput.value = '';
            // Atualizar interface sem interromper o usuário
            const statusMessage = document.querySelector('.status-message');
            statusMessage.textContent = 'Pessoa cadastrada com sucesso!';
            statusMessage.style.color = 'green';
            setTimeout(() => {
                statusMessage.textContent = '';
            }, 3000);
            
            // Atualizar lista e labels imediatamente
            updatePersonList();
            labels = await loadLabels();
        } else {
            throw new Error('Erro ao salvar imagem no servidor');
        }
    } catch (error) {
        console.error('Erro ao capturar foto:', error);
        alert('Erro ao capturar foto. Por favor, tente novamente.');
    }
};

// Atualizar lista de pessoas
const updatePersonList = async () => {
    try {
        // Ler diretamente do diretório labels
        const response = await fetch('save-face.php');
        const directories = await response.json();
        
        personList.innerHTML = '';
        directories.forEach(dir => {
            const li = document.createElement('li');
            li.textContent = dir;
            personList.appendChild(li);
        });
    } catch (error) {
        console.error('Erro ao atualizar lista de pessoas:', error);
    }
};

// Carregar labels
const loadLabels = async () => {
    try {
        // Obter lista de pessoas do diretório labels
        const response = await fetch('save-face.php');
        const pessoas = await response.json();
        
        const labels = [];
        
        for (const pessoa of pessoas) {
            try {
                const imgPath = `assets/lib/face-api/labels/${pessoa}/1.jpg`;
                const img = await faceapi.fetchImage(imgPath);
                
                const detection = await faceapi
                    .detectSingleFace(img)
                    .withFaceLandmarks()
                    .withFaceDescriptor();
                
                if (detection) {
                    labels.push(new faceapi.LabeledFaceDescriptors(pessoa, [detection.descriptor]));
                }
            } catch (error) {
                console.log(`Erro ao carregar foto de ${pessoa}`);
            }
        }
        
        return labels;
    } catch (error) {
        console.error('Erro ao carregar labels:', error);
        return [];
    }
};

// Inicializar face-api
Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri('/assets/lib/face-api/models'),
    faceapi.nets.faceLandmark68Net.loadFromUri('/assets/lib/face-api/models'),
    faceapi.nets.faceRecognitionNet.loadFromUri('/assets/lib/face-api/models'),
    faceapi.nets.faceExpressionNet.loadFromUri('/assets/lib/face-api/models'),
    faceapi.nets.ageGenderNet.loadFromUri('/assets/lib/face-api/models'),
    faceapi.nets.ssdMobilenetv1.loadFromUri('/assets/lib/face-api/models'),
]).then(() => {
    loadCameras();
    updatePersonList();
});

// Event Listeners
startCameraButton.addEventListener('click', startVideo);
capturePhotoButton.addEventListener('click', capturePhoto);

cam.addEventListener('play', async () => {
    if (!canvas) {
        canvas = faceapi.createCanvasFromMedia(cam);
        document.querySelector('.video-container').appendChild(canvas);
    }

    const canvasSize = {
        width: cam.width,
        height: cam.height
    };

    faceapi.matchDimensions(canvas, canvasSize);

    // Função para atualizar labels em tempo real
    const updateLabelsAndDetect = async () => {
        labels = await loadLabels();
        
        if (!cam.videoWidth) return;
        
        try {
            const detections = await faceapi
                .detectAllFaces(cam, new faceapi.TinyFaceDetectorOptions())
                .withFaceLandmarks()
                .withFaceExpressions()
                .withAgeAndGender()
                .withFaceDescriptors();

            const resizedDetections = faceapi.resizeResults(detections, canvasSize);
            const faceMatcher = new faceapi.FaceMatcher(labels, 0.6);
            const results = resizedDetections.map(d =>
                faceMatcher.findBestMatch(d.descriptor)
            );

            // Limpar canvas
            canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);

            // Desenhar detecções
            faceapi.draw.drawDetections(canvas, resizedDetections);
            
            // Desenhar landmarks apenas se o checkbox estiver marcado
            if (showLandmarksCheckbox.checked) {
                faceapi.draw.drawFaceLandmarks(canvas, resizedDetections);
            }

            // Desenhar informações
            resizedDetections.forEach((detection, i) => {
                const box = detection.detection.box;
                const { age, gender, genderProbability } = detection;
                const { label, distance } = results[i];
                
                const confidence = Math.round((1 - distance) * 100);
                const texto = [
                    `${label} (${confidence}%)`,
                    `${Math.round(age)} anos`,
                    `${gender === 'male' ? 'Masculino' : 'Feminino'} (${Math.round(genderProbability * 100)}%)`
                ];

                new faceapi.draw.DrawTextField(
                    texto,
                    box.bottomRight
                ).draw(canvas);
            });
        } catch (error) {
            console.error('Erro na detecção facial:', error);
        }
        
        // Agendar próxima atualização e detecção
        setTimeout(updateLabelsAndDetect, 1000); // Atualiza a cada segundo
    };

    // Iniciar loop de detecção
    updateLabelsAndDetect();
});
