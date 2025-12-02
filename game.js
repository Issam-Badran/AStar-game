// إعدادات المشهد الأساسية
let scene, camera, renderer, controls;
const gridSize = 20; 
const cellSize = 2; 
let gridData = []; 
let visualGrid = []; 
let tempObjects = []; // مصفوفة لتخزين العناصر المؤقتة (مثل الأشجار) لحذفها لاحقاً

// عناصر اللعبة
let enemyMesh, treasureMesh;
let enemyPos = { x: 0, y: 0 }; 
let treasurePos = { x: gridSize - 1, y: gridSize - 1 }; 
let currentPath = []; 
let pathfinder; 
let isMoving = false;
let moveIndex = 0; 

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();


// --- 1. تحميل الخامات (Textures) ---
const textureLoader = new THREE.TextureLoader();

// نستخدم صور حقيقية للخامات
const brickTexture = textureLoader.load('./texture/brick_diffuse.jpg');
const grassTexture = textureLoader.load('./texture/grasslight-big.jpg');
const roadTexture = textureLoader.load('./texture/road.jpg'); // تمثيل للطريق
// يمكنك استبدال رابط الطريق بأي صورة إسفلت حقيقية

// --- تعريف المواد (Materials) ---

// 1. خامة الجدار (طوب بارز)
const brickMaterial = new THREE.MeshStandardMaterial({ 
    map: brickTexture,
    roughness: 0.5,
    bumpMap: brickTexture, // لإعطاء ملمس نافر
    bumpScale: 0.2
});

// 2. خامة العشب (للـ Open Set)
const grassMaterial = new THREE.MeshStandardMaterial({ 
    map: grassTexture,
    color: 0x88ff88, // تغميق اللون قليلاً
    roughness: 1
});

// 3. خامة الطريق (للمسار النهائي)
const roadMaterial = new THREE.MeshStandardMaterial({ 
    map: roadTexture,
    color: 0x555555, // رمادي غامق للطريق
    roughness: 0.4
});

// 4. خامة الطين (الأرضية الصعبة - واقعية أكثر)
const mudMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x3e2723, // بني طيني
    roughness: 0.2,  // رطب قليلاً
    metalness: 0.1 
});

// 5. خامة الأرضية العادية
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0xc2b280 });

// 6. خامات الشجرة (للـ Closed Set)
const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4d2926 }); // جذع بني
const treeLeavesMat = new THREE.MeshStandardMaterial({ color: 0x0f5f13 }); // ورق أخضر غامق


init();
animate();

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB); 

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    
    // ضبط موقع الكاميرا المبدئي
    const centerX = gridSize * cellSize * 0.5;
    const centerZ = gridSize * cellSize * 0.5;
    camera.position.set(centerX, gridSize * cellSize * 0.8, centerZ + 20);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.getElementById('game-container').appendChild(renderer.domElement);

    // --- إضافة OrbitControls للتحكم بالماوس ---
    // تأكد من أن الملف الخاص بـ OrbitControls مضمن في صفحتك
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    
    // إعدادات التحكم
    controls.enableDamping = true; // تفعيل الانسيابية في الحركة (Inertia)
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = false;
    
    // تحديد مركز الدوران (ليكون في منتصف شبكة اللعبة بدلاً من نقطة 0,0,0)
    controls.target.set(centerX, 0, centerZ);
    
    // حدود التقريب والابتعاد (اختياري)
    controls.minDistance = 10;
    controls.maxDistance = 100;
    
    // منع النزول تحت الأرض
    controls.maxPolarAngle = Math.PI / 2 - 0.1; 

    // الإضاءة
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.9);
    directionalLight.position.set(20, 40, 20);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.left = -50;
    directionalLight.shadow.camera.right = 50;
    directionalLight.shadow.camera.top = 50;
    directionalLight.shadow.camera.bottom = -50;
    scene.add(directionalLight);

    createGrid();
    createGameObjects();

    pathfinder = new AStarPathfinder(gridData, gridSize, gridSize);
    recalculatePath();

    window.addEventListener('resize', onWindowResize, false);
    
    // --- تغيير مهم: استخدام dblclick بدلاً من mousedown ---
    // هذا يمنع وضع الجدران بالخطأ أثناء تدوير الكاميرا
    document.addEventListener('dblclick', onDocumentDoubleClick, false);
}
function createGrid() {
    const planeGeo = new THREE.PlaneGeometry(cellSize * 0.95, cellSize * 0.95);
    planeGeo.rotateX(-Math.PI / 2); 

    for (let i = 0; i < gridSize; i++) {
        gridData[i] = [];
        visualGrid[i] = [];
        for (let j = 0; j < gridSize; j++) {
            // الطين بنسبة 15%
            let isMud = Math.random() < 0.15; 
            let cost = isMud ? 5 : 1;
            
            let mat = isMud ? mudMaterial.clone() : groundMaterial.clone();

            let tile = new THREE.Mesh(planeGeo, mat);
            tile.position.set(i * cellSize + cellSize / 2, 0, j * cellSize + cellSize / 2);
            tile.receiveShadow = true; 
            
            // إذا كان طين، نخفضه قليلاً ليبدو كحفرة
            if (isMud) tile.position.y = -0.1;

            tile.userData = { gridX: i, gridY: j };
            
            scene.add(tile);
            
            gridData[i][j] = { isWall: false, cost: cost, originalMat: mat };
            visualGrid[i][j] = tile;
        }
    }
}

// --- دالة مساعدة لإنشاء شجرة 3D ---
function createSimpleTree() {
    const treeGroup = new THREE.Group();

    // الجذع
    const trunkGeo = new THREE.CylinderGeometry(cellSize * 0.1, cellSize * 0.15, cellSize * 0.6, 8);
    const trunk = new THREE.Mesh(trunkGeo, treeTrunkMat);
    trunk.position.y = cellSize * 0.3;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    // الأوراق (مخروط)
    const leavesGeo = new THREE.ConeGeometry(cellSize * 0.4, cellSize * 0.8, 8);
    const leaves = new THREE.Mesh(leavesGeo, treeLeavesMat);
    leaves.position.y = cellSize * 0.9;
    leaves.castShadow = true;
    treeGroup.add(leaves);

    return treeGroup;
}

function createGameObjects() {
    enemyMesh = createCarModel();
    updateObjectPosition(enemyMesh, enemyPos);
    scene.add(enemyMesh);

    treasureMesh = createTreasureModel();
    updateObjectPosition(treasureMesh, treasurePos);
    scene.add(treasureMesh);
}

// دالة السيارة
function createCarModel() {
    const carGroup = new THREE.Group();
    // جسم السيارة
    const bodyGeo = new THREE.BoxGeometry(cellSize * 0.5, cellSize * 0.25, cellSize * 0.8);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xff00ff }); 
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = cellSize * 0.25;
    carGroup.add(body);
    // السقف
    const cabinGeo = new THREE.BoxGeometry(cellSize * 0.4, cellSize * 0.2, cellSize * 0.4);
    const cabinMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, cellSize * 0.45, 0);
    carGroup.add(cabin);
    // العجلات
    const wheelGeo = new THREE.CylinderGeometry(cellSize * 0.15, cellSize * 0.15, cellSize * 0.1, 16);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const wheelPositions = [
        { x: -0.3, z: 0.25 }, { x: 0.3, z: 0.25 }, 
        { x: -0.3, z: -0.25 }, { x: 0.3, z: -0.25 }
    ];
    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2; 
        wheel.position.set(pos.x * cellSize, cellSize * 0.15, pos.z * cellSize);
        carGroup.add(wheel);
    });
    return carGroup;
}

// دالة الكنز
// دالة شارة النهاية (علم السباق)
function createTreasureModel() {
    const finishGroup = new THREE.Group();

    // 1. العمود (Pole)
    const poleHeight = cellSize * 2;
    const poleGeo = new THREE.CylinderGeometry(cellSize * 0.05, cellSize * 0.05, poleHeight, 8);
    const poleMat = new THREE.MeshStandardMaterial({ 
        color: 0xC0C0C0, // فضي
        roughness: 0.4,
        metalness: 0.8
    });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = poleHeight / 2; // وضع العمود فوق الأرض
    finishGroup.add(pole);

    // 2. العلم (Flag) - سنبنيه من 4 مربعات صغيرة لعمل شكل الشطرنج
    const flagSize = cellSize * 0.8; // حجم العلم الكلي
    const segSize = flagSize / 2;    // حجم المربع الواحد
    
    const blackMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const flagGeo = new THREE.BoxGeometry(segSize, segSize, 0.05); // سمك بسيط

    // المربع 1: أسود (أعلى يسار)
    const q1 = new THREE.Mesh(flagGeo, blackMat);
    q1.position.set(0, poleHeight - segSize/2, 0);

    // المربع 2: أبيض (أعلى يمين)
    const q2 = new THREE.Mesh(flagGeo, whiteMat);
    q2.position.set(segSize, poleHeight - segSize/2, 0);

    // المربع 3: أبيض (أسفل يسار)
    const q3 = new THREE.Mesh(flagGeo, whiteMat);
    q3.position.set(0, poleHeight - (segSize * 1.5), 0);

    // المربع 4: أسود (أسفل يمين)
    const q4 = new THREE.Mesh(flagGeo, blackMat);
    q4.position.set(segSize, poleHeight - (segSize * 1.5), 0);

    // تجميع أجزاء العلم
    const flagPart = new THREE.Group();
    flagPart.add(q1, q2, q3, q4);
    
    // إزاحة العلم ليكون ملتصقاً بالعمود
    flagPart.position.x = cellSize * 0.05; 
    
    finishGroup.add(flagPart);

    // 3. قاعدة صغيرة دائرية (تثبيت العمود بالأرض)
    const baseGeo = new THREE.CylinderGeometry(cellSize * 0.2, cellSize * 0.25, 0.1, 16);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.05;
    finishGroup.add(base);

    // تدوير العلم قليلاً ليكون مرئياً بشكل جيد للكاميرا
    finishGroup.rotation.y = -Math.PI / 4;

    return finishGroup;
}
// --- دالة الحساب والرسم المعدلة ---
function recalculatePath() {
    document.getElementById('status').innerText = "الحالة: جارِ حساب المسار...";
    document.getElementById('status').style.color = "yellow";

    resetVisualGrid(); // تنظيف الرسومات السابقة

    const result = pathfinder.findPath(enemyPos, treasurePos);
    currentPath = result.path;

    // 1. Closed Set = زراعة أشجار (Trees)
    result.closedSet.forEach(node => {
        // نستثني نقطة البداية والنهاية والمسار النهائي لكي لا نزرع فوقهم شجر
        // وأيضاً نستثني النقاط التي أصبحت جزءاً من المسار النهائي (لأن الطريق أهم من الشجر)
        let isPartOfPath = currentPath.some(pathNode => pathNode.x === node.x && pathNode.y === node.y);
        
        if (!isPartOfPath && (node.x !== enemyPos.x || node.y !== enemyPos.y) && (node.x !== treasurePos.x || node.y !== treasurePos.y)) {
            
            // إنشاء شجرة
            const tree = createSimpleTree();
            // وضعها في منتصف المربع
            tree.position.set(
                node.x * cellSize + cellSize / 2, 
                0, 
                node.y * cellSize + cellSize / 2
            );
            
            scene.add(tree);
            tempObjects.push(tree); // تخزينها لنحذفها لاحقاً
        }
    });

    // 2. Open Set = عشب (Grass Texture)
    result.openSet.forEach(node => {
        let isPartOfPath = currentPath.some(pathNode => pathNode.x === node.x && pathNode.y === node.y);
        if (!isPartOfPath) {
            let tile = visualGrid[node.x][node.y];
            tile.material = grassMaterial;
        }
    });

    // 3. المسار النهائي = طريق (Road Texture)
    currentPath.forEach(node => {
        let tile = visualGrid[node.x][node.y];
        tile.material = roadMaterial;
        tile.position.y = 0.02; // رفع الطريق قليلاً جداً لمنع التداخل
    });

    if (currentPath.length > 0) {
        moveIndex = 0;
        isMoving = true;
        document.getElementById('status').innerText = "الحالة: تم العثور على المسار! يتحرك...";
        document.getElementById('status').style.color = "#00ff00";
    } else {
         document.getElementById('status').innerText = "الحالة: لا يوجد مسار (محاصر)!";
         document.getElementById('status').style.color = "red";
         isMoving = false;
    }
}

// --- دالة التنظيف (مهمة جداً لإزالة الأشجار) ---
function resetVisualGrid() {
    // 1. حذف جميع الكائنات المؤقتة (الأشجار) من المشهد
    tempObjects.forEach(obj => {
        scene.remove(obj);
        // تنظيف الذاكرة (اختياري لكن جيد للأداء)
        obj.traverse((child) => {
            if (child.isMesh) {
                child.geometry.dispose();
                // لا نحذف الخامة لأننا نستخدمها مرة أخرى
            }
        });
    });
    tempObjects = []; // تصفير المصفوفة

    // 2. إعادة مربعات الشبكة لحالتها الأصلية
    for (let i = 0; i < gridSize; i++) {
        for (let j = 0; j < gridSize; j++) {
            let data = gridData[i][j];
            let tile = visualGrid[i][j];

            if (data.isWall) {
                // إذا كان جداراً: نتأكد أنه مكعب (3D Wall)
                if (tile.geometry.type !== 'BoxGeometry') {
                    tile.geometry = new THREE.BoxGeometry(cellSize, cellSize, cellSize);
                    tile.position.y = cellSize / 2; 
                }
                tile.material = brickMaterial;

            } else {
                // إذا كان أرضية
                if (tile.geometry.type !== 'PlaneGeometry') {
                    tile.geometry = new THREE.PlaneGeometry(cellSize * 0.95, cellSize * 0.95);
                    tile.geometry.rotateX(-Math.PI / 2);
                }
                
                // استعادة الخامة الأصلية (طين أو عادي)
                tile.material = data.originalMat;
                
                // إعادة ضبط الارتفاع
                tile.position.y = (data.cost > 1) ? -0.1 : 0;
            }
        }
    }
}

function moveEnemy() {
    if (!isMoving || currentPath.length === 0) return;

    const targetNode = currentPath[moveIndex];
    const targetVec = new THREE.Vector3(
        targetNode.x * cellSize + cellSize / 2,
        cellSize / 2,
        targetNode.y * cellSize + cellSize / 2
    );

    let currentTileCost = gridData[enemyPos.x][enemyPos.y].cost;
    let speed = 0.15 / currentTileCost; 

    enemyMesh.lookAt(targetVec);
    enemyMesh.position.lerp(targetVec, speed);

    if (enemyMesh.position.distanceTo(targetVec) < 0.1) {
        enemyPos.x = targetNode.x;
        enemyPos.y = targetNode.y;
        moveIndex++;

        if (moveIndex >= currentPath.length) {
            isMoving = false;
             document.getElementById('status').innerText = "الحالة: وصل إلى الكنز!";
             document.getElementById('status').style.color = "gold";
        }
        
        // إعادة الحساب إذا ظهر جدار مفاجئ
        if(moveIndex < currentPath.length && gridData[currentPath[moveIndex].x][currentPath[moveIndex].y].isWall) {
             console.log("Path blocked! Recalculating...");
             recalculatePath();
        }
    }
}

function updateObjectPosition(mesh, pos) {
    mesh.position.set(
        pos.x * cellSize + cellSize / 2,
        cellSize / 2,
        pos.y * cellSize + cellSize / 2
    );
}

function onDocumentMouseDown(event) {
    event.preventDefault();
    if (event.button !== 0) return; 

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(visualGrid.flat());

    if (intersects.length > 0) {
        const tile = intersects[0].object;
        const gx = tile.userData.gridX;
        const gy = tile.userData.gridY;

        if ((gx === enemyPos.x && gy === enemyPos.y) || (gx === treasurePos.x && gy === treasurePos.y)) {
            return;
        }

        gridData[gx][gy].isWall = !gridData[gx][gy].isWall;
        recalculatePath();
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    
    // تحديث المتحكمات في كل إطار (ضروري لخاصية Damping)
    if (controls) controls.update();
    
    moveEnemy();
    renderer.render(scene, camera);
}
function onDocumentDoubleClick(event) {
    event.preventDefault();
    
    // حساب موقع الماوس
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(visualGrid.flat());

    if (intersects.length > 0) {
        const tile = intersects[0].object;
        const gx = tile.userData.gridX;
        const gy = tile.userData.gridY;

        // منع التعديل فوق اللاعب أو الكنز
        if ((gx === enemyPos.x && gy === enemyPos.y) || (gx === treasurePos.x && gy === treasurePos.y)) {
            return;
        }

        gridData[gx][gy].isWall = !gridData[gx][gy].isWall;
        recalculatePath();
    }
}

// function moveCamera(direction) {
//     const moveStep = 5; 
//     const zoomStep = 5;
//     const centerX = gridSize * cellSize * 0.5;
//     const centerZ = gridSize * cellSize * 0.5;

//     switch (direction) {
//         case 'forward': camera.position.z -= moveStep; break;
//         case 'backward': camera.position.z += moveStep; break;
//         case 'left': camera.position.x -= moveStep; break;
//         case 'right': camera.position.x += moveStep; break;
//         case 'zoomIn': camera.position.y -= zoomStep; break;
//         case 'zoomOut': camera.position.y += zoomStep; break;
//         case 'reset': camera.position.set(centerX, gridSize * cellSize * 0.8, centerZ + 20); break;
//     }
//     camera.lookAt(centerX, 0, centerZ);
// }