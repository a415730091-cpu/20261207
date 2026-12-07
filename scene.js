// 宣告儲存所有會移動的路人與腳踏車騎士的陣列
let movers = [];
// 宣告儲存 5 個集章點資料與 3D 圓圈物件的陣列
let stampSpots = [];
// 宣告玩家角色群組與各部位參考
let playerRig = {
  group: null,       // 玩家整體 3D 群組
  torsoMat: null,    // 上衣材質
  hairMat: null,     // 頭髮材質
  hatMesh: null,     // 帽子網格
  bagMesh: null,     // 背包網格
  petGroup: null,    // 寵物群組
  leftLeg: null,     // 左腳網格
  rightLeg: null,    // 右腳網格
  targetPos: null,   // 玩家移動目標座標
  isMoving: false,   // 玩家是否正在移動中
  activeSpotId: null // 玩家目前正在挑戰或已抵達的集章點 ID
};

// 建立並回傳包含黃黑斜條紋的 Canvas 材質貼圖
function createHazardTexture() {
  // 建立一個 2D 畫布元素用來繪製條紋
  const canvas = document.createElement('canvas');
  // 設定畫布寬度為 128 像素
  canvas.width = 128;
  // 設定畫布高度為 128 像素
  canvas.height = 128;
  // 取得 2D 繪圖上下文
  const ctx = canvas.getContext('2d');

  // 將整個背景填滿警示黃色
  ctx.fillStyle = '#f1c40f';
  // 繪製填滿畫布的矩形
  ctx.fillRect(0, 0, 128, 128);

  // 設定斜條紋為深黑色
  ctx.fillStyle = '#222222';
  // 透過迴圈繪製多條斜向平行四邊形黑條紋
  for (let i = -128; i < 256; i += 32) {
    // 開始繪製路徑
    ctx.beginPath();
    // 移動到左上起點
    ctx.moveTo(i, 0);
    // 畫線到右上點
    ctx.lineTo(i + 16, 0);
    // 畫線到右下點（產生 45 度傾斜）
    ctx.lineTo(i - 16, 128);
    // 畫線到左下點
    ctx.lineTo(i - 32, 128);
    // 封閉路徑
    ctx.closePath();
    // 填滿黑色
    ctx.fill();
  }

  // 將畫布轉換為 Three.js 貼圖物件
  const texture = new THREE.CanvasTexture(canvas);
  // 設定貼圖在水平方向重複包裹
  texture.wrapS = THREE.RepeatWrapping;
  // 設定貼圖在垂直方向重複包裹
  texture.wrapT = THREE.RepeatWrapping;
  // 設定貼圖重複次數以符合平台長寬比例
  texture.repeat.set(6, 1);
  // 回傳製作好的材質貼圖
  return texture;
}

// 建立單一正方形浮動平台（含側面黃黑斜條紋）
function createPlatform(x, z, size, height) {
  // 建立平台群組方便統一管理
  const group = new THREE.Group();
  // 建立平台的主體幾何方塊
  const geo = new THREE.BoxGeometry(size, height, size);
  // 建立頂部與底部的草地/地面材質
  const topMat = new THREE.MeshStandardMaterial({ color: 0x95d5b2, roughness: 0.8 });
  // 建立側面的黃黑斜條紋材質
  const sideMat = new THREE.MeshStandardMaterial({ map: createHazardTexture(), roughness: 0.6 });
  // 依照 BoxGeometry 六個面的順序分配材質（右、左、上、下、前、後）
  const materials = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
  // 組合幾何與材質成為網格物件
  const mesh = new THREE.Mesh(geo, materials);
  // 設定平台位置，讓頂面剛好對齊 Y = 0 的基準線
  mesh.position.set(x, -height / 2, z);
  // 加上自訂標籤方便射線偵測辨識為可走地面
  mesh.userData.isWalkable = true;
  // 開啟接收陰影功能
  mesh.receiveShadow = true;
  // 開啟投射陰影功能
  mesh.castShadow = true;
  // 將網格加入群組
  group.add(mesh);
  // 回傳平台群組
  return group;
}

// 建立連接兩座平台的木頭橋樑與木頭欄杆
function createBridge(x1, z1, x2, z2, width) {
  // 建立橋樑群組
  const bridgeGroup = new THREE.Group();
  // 計算兩點之間的 X 軸距離
  const dx = x2 - x1;
  // 計算兩點之間的 Z 軸距離
  const dz = z2 - z1;
  // 計算橋樑總長度
  const length = Math.hypot(dx, dz);
  // 計算橋樑的旋轉角度
  const angle = Math.atan2(dx, dz);

  // 建立木頭材質（暖棕色）
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.85 });
  // 建立深色木頭材質（用於欄杆柱子）
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f4518, roughness: 0.9 });

  // 建立橋面木板幾何體
  const deckGeo = new THREE.BoxGeometry(width, 0.3, length);
  // 建立橋面網格
  const deck = new THREE.Mesh(deckGeo, woodMat);
  // 橋面略高於平台表面避免破圖
  deck.position.y = 0.05;
  // 標記橋面也可讓玩家行走
  deck.userData.isWalkable = true;
  // 橋面可投射與接收陰影
  deck.castShadow = true;
  deck.receiveShadow = true;
  // 將橋面加入群組
  bridgeGroup.add(deck);

  // 設定欄杆高度
  const railHeight = 0.9;
  // 設定欄杆扶手幾何體（左右各一根長橫木）
  const railGeo = new THREE.BoxGeometry(0.15, 0.15, length);
  // 建立左側扶手
  const leftRail = new THREE.Mesh(railGeo, woodMat);
  // 設定左側扶手位置
  leftRail.position.set(-width / 2 + 0.15, railHeight, 0);
  // 開啟陰影
  leftRail.castShadow = true;
  // 加入群組
  bridgeGroup.add(leftRail);

  // 建立右側扶手
  const rightRail = new THREE.Mesh(railGeo, woodMat);
  // 設定右側扶手位置
  rightRail.position.set(width / 2 - 0.15, railHeight, 0);
  // 開啟陰影
  rightRail.castShadow = true;
  // 加入群組
  bridgeGroup.add(rightRail);

  // 計算欄杆立柱的數量（每隔 1.5 單位放一根）
  const postCount = Math.floor(length / 1.5);
  // 建立立柱幾何體
  const postGeo = new THREE.BoxGeometry(0.18, railHeight, 0.18);
  // 迴圈產生左右兩排木頭立柱
  for (let i = 0; i <= postCount; i++) {
    // 計算目前立柱在橋上的 Z 軸偏移量
    const zPos = -length / 2 + (length / postCount) * i;
    // 建立左側立柱
    const leftPost = new THREE.Mesh(postGeo, darkWoodMat);
    // 設定左側立柱座標
    leftPost.position.set(-width / 2 + 0.15, railHeight / 2, zPos);
    // 開啟陰影
    leftPost.castShadow = true;
    // 加入群組
    bridgeGroup.add(leftPost);

    // 建立右側立柱
    const rightPost = new THREE.Mesh(postGeo, darkWoodMat);
    // 設定右側立柱座標
    rightPost.position.set(width / 2 - 0.15, railHeight / 2, zPos);
    // 開啟陰影
    rightPost.castShadow = true;
    // 加入群組
    bridgeGroup.add(rightPost);
  }

  // 將整座橋移動到兩座平台的中點
  bridgeGroup.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  // 旋轉橋樑使其對準兩座平台
  bridgeGroup.rotation.y = angle;
  // 回傳橋樑群組
  return bridgeGroup;
}

// 建立低多邊形樹木（圓柱樹幹 + 三顆大小不同的綠色或紫色多面體球）
function createLowPolyTree(x, z, isPurple = false) {
  // 建立樹木群組
  const tree = new THREE.Group();
  // 設定樹木在平台上的座標
  tree.position.set(x, 0, z);

  // 建立圓柱體樹幹幾何（頂部半徑 0.25、底部半徑 0.4、高度 2.2、8 邊形低多邊形風格）
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.2, 8);
  // 建立樹幹材質
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7f4f24, flatShading: true });
  // 建立樹幹網格
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  // 將樹幹往上移動一半高度使其底部貼地
  trunk.position.y = 1.1;
  // 開啟投射與接收陰影
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  // 加入樹木群組
  tree.add(trunk);

  // 根據參數決定樹葉是紫色系還是綠色系
  const colors = isPurple
    ? [0x9d4edd, 0x7b2cbf, 0xc77dff] // 紫色多面體色票
    : [0x52b788, 0x40916c, 0x74c69d]; // 綠色多面體色票

  // 定義三顆大小與位置不同的多面體樹冠參數
  const foliageSpecs = [
    { radius: 1.3, y: 2.6, x: 0, z: 0, color: colors[0] },       // 主樹冠（最大）
    { radius: 0.95, y: 3.4, x: 0.45, z: 0.3, color: colors[1] }, // 右上副樹冠（中型）
    { radius: 0.75, y: 2.9, x: -0.55, z: -0.35, color: colors[2] } // 左側副樹冠（小型）
  ];

  // 迴圈建立三顆二十面體（IcosahedronGeometry）模擬低多邊形樹葉球
  foliageSpecs.forEach((spec) => {
    // 建立細節等級為 0 的二十面體幾何，呈現銳利的低多邊形切面
    const leafGeo = new THREE.IcosahedronGeometry(spec.radius, 0);
    // 建立平面著色（flatShading）材質突顯低多邊形光影
    const leafMat = new THREE.MeshStandardMaterial({ color: spec.color, flatShading: true });
    // 建立樹葉網格
    const leafMesh = new THREE.Mesh(leafGeo, leafMat);
    // 設定每顆樹葉球的相對位置
    leafMesh.position.set(spec.x, spec.y, spec.z);
    // 隨機旋轉角度讓每棵樹看起來更自然
    leafMesh.rotation.set(Math.random(), Math.random(), Math.random());
    // 開啟陰影
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    // 加入樹木群組
    tree.add(leafMesh);
  });

  // 回傳整棵樹
  return tree;
}

// 建立公園長椅（使用方塊與圓柱拼出）
function createBench(x, z, rotationY = 0) {
  // 建立長椅群組
  const bench = new THREE.Group();
  // 設定長椅位置與朝向
  bench.position.set(x, 0, z);
  bench.rotation.y = rotationY;

  // 建立木頭椅面與椅背材質
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, flatShading: true });
  // 建立鑄鐵椅腳材質
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x333333, flatShading: true });

  // 建立椅面方塊
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.8), woodMat);
  // 設定椅面高度
  seat.position.set(0, 0.55, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  bench.add(seat);

  // 建立椅背方塊
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.15), woodMat);
  // 設定椅背位置與微傾角度
  back.position.set(0, 0.95, -0.35);
  back.rotation.x = -0.15;
  back.castShadow = true;
  back.receiveShadow = true;
  bench.add(back);

  // 建立左右兩側椅腳（圓柱體）
  const legGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6);
  // 定義四隻腳的 X 與 Z 座標
  const legPositions = [[-0.9, 0.25], [0.9, 0.25], [-0.9, -0.25], [0.9, -0.25]];
  // 迴圈建立四隻椅腳
  legPositions.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(lx, 0.275, lz);
    leg.castShadow = true;
    bench.add(leg);
  });

  // 回傳長椅群組
  return bench;
}

// 建立復古路燈（圓柱燈柱 + 球形發光燈罩）
function createStreetLamp(x, z) {
  // 建立路燈群組
  const lamp = new THREE.Group();
  // 設定路燈座標
  lamp.position.set(x, 0, z);

  // 建立深灰色金屬燈柱材質
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, flatShading: true });
  // 建立圓柱形底座
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.4, 8), poleMat);
  base.position.y = 0.2;
  base.castShadow = true;
  lamp.add(base);

  // 建立細長圓柱形燈桿
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), poleMat);
  pole.position.y = 1.8;
  pole.castShadow = true;
  lamp.add(pole);

  // 建立發光燈泡材質
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffd166,
    emissiveIntensity: 0.8,
    flatShading: true
  });
  // 建立低多邊形球體作為燈罩
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), bulbMat);
  // 將燈罩放在燈桿頂端
  bulb.position.y = 3.7;
  lamp.add(bulb);

  // 回傳路燈群組
  return lamp;
}

// 建立可自訂外觀的玩家角色與跟隨的小寵物
function createPlayerCharacter(scene, startPos) {
  // 建立玩家角色群組
  const group = new THREE.Group();
  // 設定初始位置
  group.position.copy(startPos);

  // 建立可動態變色的上衣材質
  const torsoMat = new THREE.MeshStandardMaterial({ color: 0xff595e, flatShading: true });
  // 建立可動態變色的頭髮材質
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, flatShading: true });
  // 建立膚色材質
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcdb2, flatShading: true });
  // 建立深色褲子材質
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, flatShading: true });

  // 建立上衣方塊
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.28), torsoMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  group.add(torso);

  // 建立頭部球體
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), skinMat);
  head.position.y = 1.46;
  head.castShadow = true;
  group.add(head);

  // 建立頭髮圓頂（位於頭部上方與後方）
  const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), hairMat);
  hair.position.set(0, 1.54, -0.04);
  hair.scale.set(1.02, 0.78, 1.05);
  hair.castShadow = true;
  group.add(hair);

  // 建立帽子（圓柱帽簷 + 圓柱帽頂）
  const hatGroup = new THREE.Group();
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0xffca3a, flatShading: true })
  );
  brim.position.y = 1.72;
  brim.castShadow = true;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xffca3a, flatShading: true })
  );
  crown.position.y = 1.84;
  crown.castShadow = true;
  hatGroup.add(brim);
  hatGroup.add(crown);
  group.add(hatGroup);

  // 建立背包（方塊，背在角色背後 -Z 方向）
  const bagMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.46, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x6a4c93, flatShading: true })
  );
  bagMesh.position.set(0, 0.92, -0.23);
  bagMesh.castShadow = true;
  group.add(bagMesh);

  // 建立左腳與右腳
  const legGeo = new THREE.BoxGeometry(0.16, 0.52, 0.18);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.26, 0);
  rightLeg.position.set(0.13, 0.26, 0);
  leftLeg.castShadow = true;
  rightLeg.castShadow = true;
  group.add(leftLeg);
  group.add(rightLeg);

  // 建立跟隨玩家的小寵物群組（獨立放在世界座標中平滑跟隨）
  const petGroup = new THREE.Group();
  petGroup.position.set(startPos.x + 1.1, 0, startPos.z + 0.8);
  // 寵物身體球體
  const petBody = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.26, 1),
    new THREE.MeshStandardMaterial({ color: 0xff9f1c, flatShading: true })
  );
  petBody.position.y = 0.28;
  petBody.castShadow = true;
  petGroup.add(petBody);
  // 寵物小耳朵（兩顆小方塊）
  const earGeo = new THREE.BoxGeometry(0.08, 0.16, 0.08);
  const earMat = new THREE.MeshStandardMaterial({ color: 0xe76f51, flatShading: true });
  const earL = new THREE.Mesh(earGeo, earMat);
  const earR = new THREE.Mesh(earGeo, earMat);
  earL.position.set(-0.11, 0.56, 0);
  earR.position.set(0.11, 0.56, 0);
  petGroup.add(earL);
  petGroup.add(earR);

  // 將玩家與寵物加入場景
  scene.add(group);
  scene.add(petGroup);

  // 儲存參考至全域 playerRig
  playerRig.group = group;
  playerRig.torsoMat = torsoMat;
  playerRig.hairMat = hairMat;
  playerRig.hatMesh = hatGroup;
  playerRig.bagMesh = bagMesh;
  playerRig.petGroup = petGroup;
  playerRig.leftLeg = leftLeg;
  playerRig.rightLeg = rightLeg;
}

// 依據 UI 控制項即時更新玩家外觀（上衣、頭髮、帽子、背包、寵物）
function syncPlayerAppearanceFromUI() {
  // 若玩家尚未建立則略過
  if (!playerRig.group) return;
  // 讀取上衣顏色輸入值
  const shirtVal = document.getElementById('shirt-color').value;
  // 讀取頭髮顏色輸入值
  const hairVal = document.getElementById('hair-color').value;
  // 讀取是否戴帽子勾選狀態
  const hasHat = document.getElementById('has-hat').checked;
  // 讀取是否背背包勾選狀態
  const hasBag = document.getElementById('has-bag').checked;
  // 讀取是否帶寵物勾選狀態
  const hasPet = document.getElementById('has-pet').checked;

  // 更新 3D 材質顏色
  playerRig.torsoMat.color.set(shirtVal);
  playerRig.hairMat.color.set(hairVal);
  // 切換帽子、背包與寵物的顯示狀態
  playerRig.hatMesh.visible = hasHat;
  playerRig.bagMesh.visible = hasBag;
  playerRig.petGroup.visible = hasPet;
}

// 產生簡單的加減乘數學題目與答案
function generateMathProblem(index) {
  // 依照關卡編號設計不同難度的小算術
  const a = 3 + index * 2 + Math.floor(Math.random() * 5);
  const b = 2 + index + Math.floor(Math.random() * 6);
  if (index % 3 === 0) {
    return { text: `${a} + ${b} = ?`, answer: a + b };
  } else if (index % 3 === 1) {
    return { text: `${a + b} - ${b} = ?`, answer: a };
  } else {
    const smallA = 2 + Math.floor(Math.random() * 5);
    const smallB = 2 + Math.floor(Math.random() * 4);
    return { text: `${smallA} × ${smallB} = ?`, answer: smallA * smallB };
  }
}

// 建立 5 個集章點，在地上畫白色圓圈並記錄資訊供 p5.js 畫白色膠囊標籤
function createStampSpots(scene) {
  // 定義 5 個集章點的位置、編號、名稱與說明
  const defs = [
    { id: 1, name: '北岸觀景台', x: -12, z: -6, desc: '位於左上方主島的觀景處，可俯瞰水面與黃黑斜條紋平台邊緣。' },
    { id: 2, name: '紫櫻林蔭道', x: -13, z: -10, desc: '種植著低多邊形綠色與紫色多面體樹的靜謐角落，適合稍作停留。' },
    { id: 3, name: '東島長椅區', x: 10, z: -7, desc: '右上方島嶼設有木頭長椅與復古路燈，是島上騎單車旅人的熱門休息點。' },
    { id: 4, name: '南灣木橋口', x: 0, z: 8, desc: '靠近連接橋樑的南側平台入口，能看見來往穿梭的步行者與騎士。' },
    { id: 5, name: '燈塔廣場', x: 2, z: 12, desc: '下方島嶼深處的集章終點，完成這裡的挑戰就能集滿全部 5 枚印章！' }
  ];

  // 迴圈建立每個集章點的地面白色圓圈
  defs.forEach((d, idx) => {
    // 圓圈半徑設定為 1.45 單位
    const radius = 1.45;
    // 建立圓環幾何體，略高於地面（Y = 0.03）避免破圖
    const ringGeo = new THREE.RingGeometry(radius - 0.16, radius, 32);
    // 初始為純白色材質
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(d.x, 0.03, d.z);
    scene.add(ringMesh);

    // 建立半透明圓面填色，答對變綠、答錯變紅
    const fillGeo = new THREE.CircleGeometry(radius - 0.16, 32);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.set(d.x, 0.025, d.z);
    scene.add(fillMesh);

    // 存入 stampSpots 陣列
    stampSpots.push({
      id: d.id,
      labelText: `${d.id}. ${d.name}`,
      name: d.name,
      desc: d.desc,
      x: d.x,
      z: d.z,
      radius: radius,
      ringMat: ringMat,
      fillMat: fillMat,
      completed: false,       // 是否已答對集章
      wrongAttempt: false,    // 是否曾經答錯（答錯時圓圈變紅）
      problem: generateMathProblem(idx)
    });
  });
}

// 讓玩家角色走向指定座標，並可選擇是否綁定某個集章點
function commandPlayerMoveTo(x, z, spotId = null) {
  if (!playerRig.group) return;
  playerRig.targetPos = new THREE.Vector3(x, 0, z);
  playerRig.isMoving = true;
  playerRig.activeSpotId = spotId;
}

// 建立步行路人或騎腳踏車的人，並設定從起點到終點的移動路徑
function createMover(type, startPos, endPos, speed, colorHex) {
  // 建立角色總群組
  const group = new THREE.Group();
  // 設定初始位置
  group.position.copy(startPos);

  // 建立衣服材質
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, flatShading: true });
  // 建立膚色頭部材質
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffcdb2, flatShading: true });
  // 建立深色褲子材質
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, flatShading: true });

  // 建立身體方塊
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.25), bodyMat);
  torso.position.y = type === 'cyclist' ? 1.05 : 0.85;
  torso.castShadow = true;
  group.add(torso);

  // 建立低多邊形球體頭部
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), headMat);
  head.position.y = type === 'cyclist' ? 1.6 : 1.4;
  head.castShadow = true;
  group.add(head);

  // 建立左腳與右腳（方塊）
  const legGeo = new THREE.BoxGeometry(0.16, 0.5, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.12, 0.35, 0);
  rightLeg.position.set(0.12, 0.35, 0);
  leftLeg.castShadow = true;
  rightLeg.castShadow = true;
  group.add(leftLeg);
  group.add(rightLeg);

  // 如果是騎腳踏車的路人，額外組裝簡易低多邊形腳踏車
  let frontWheel = null;
  let backWheel = null;
  if (type === 'cyclist') {
    // 建立腳踏車車架材質
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe63946, flatShading: true });
    // 建立輪胎材質
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, flatShading: true });

    // 建立車架主橫桿（方塊）
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.3), frameMat);
    frame.position.set(0, 0.55, 0);
    frame.castShadow = true;
    group.add(frame);

    // 建立車把手（方塊）
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), frameMat);
    handlebar.position.set(0, 0.95, 0.45);
    handlebar.castShadow = true;
    group.add(handlebar);

    // 建立前輪與後輪（扁平圓柱體）
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12);
    // 將圓柱旋轉 90 度使其立起來像輪子
    wheelGeo.rotateZ(Math.PI / 2);

    // 建立前輪網格
    frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    frontWheel.position.set(0, 0.32, 0.6);
    frontWheel.castShadow = true;
    group.add(frontWheel);

    // 建立後輪網格
    backWheel = new THREE.Mesh(wheelGeo, wheelMat);
    backWheel.position.set(0, 0.32, -0.6);
    backWheel.castShadow = true;
    group.add(backWheel);
  }

  // 讓角色朝向終點方向
  group.lookAt(endPos);

  // 將角色資料與動畫狀態存入全域陣列 movers
  movers.push({
    mesh: group,
    type: type,
    start: startPos.clone(),
    end: endPos.clone(),
    speed: speed,
    progress: Math.random(),
    direction: 1,
    leftLeg: leftLeg,
    rightLeg: rightLeg,
    frontWheel: frontWheel,
    backWheel: backWheel
  });

  // 回傳角色網格
  return group;
}

// 初始化整個 3D 場景的物件、水面、平台、集章點與路人
function buildWorld(scene) {
  // 重置陣列避免重複建構時累加
  movers = [];
  stampSpots = [];

  // 1. 建立淺藍色水面（超大平面）
  const waterGeo = new THREE.PlaneGeometry(300, 300);
  // 建立帶有些微反光的淺藍色水面材質
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7bdff2,
    roughness: 0.25,
    metalness: 0.1
  });
  // 建立水面網格
  const water = new THREE.Mesh(waterGeo, waterMat);
  // 將平面水平躺平
  water.rotation.x = -Math.PI / 2;
  // 水面高度略低於平台頂面（Y = -0.8）
  water.position.y = -0.8;
  // 水面接收陰影
  water.receiveShadow = true;
  // 將水面加入場景
  scene.add(water);

  // 2. 建立三塊浮在水面上的方形平台（側面有黃黑斜條紋）
  scene.add(createPlatform(-12, -8, 12, 1.6));
  scene.add(createPlatform(10, -8, 11, 1.6));
  scene.add(createPlatform(0, 11, 13, 1.6));

  // 3. 建立連接平台的木頭欄杆橋樑
  scene.add(createBridge(-6, -8, 4.5, -8, 2.6));
  scene.add(createBridge(7, -2.5, 3, 4.5, 2.6));
  scene.add(createBridge(-3, 4.5, -8, -2, 2.6));

  // 4. 在三塊平台上擺放綠色與紫色的低多邊形樹
  scene.add(createLowPolyTree(-15, -11, false));
  scene.add(createLowPolyTree(-10, -12, true));
  scene.add(createLowPolyTree(-16, -5, false));

  scene.add(createLowPolyTree(13, -11, true));
  scene.add(createLowPolyTree(8, -11, false));
  scene.add(createLowPolyTree(13, -5, false));

  scene.add(createLowPolyTree(-4, 14, false));
  scene.add(createLowPolyTree(4, 14, true));
  scene.add(createLowPolyTree(0, 15, false));

  // 5. 在平台上擺放長椅與路燈
  scene.add(createBench(-12, -11.5, 0));
  scene.add(createStreetLamp(-9.5, -10.5));
  scene.add(createStreetLamp(-7, -6.2));

  scene.add(createBench(11, -10.2, -Math.PI / 4));
  scene.add(createStreetLamp(6, -6.2));

  scene.add(createBench(0, 14.2, Math.PI));
  scene.add(createStreetLamp(-3.5, 12.8));
  scene.add(createStreetLamp(3.5, 12.8));

  // 6. 建立 5 個集章點
  createStampSpots(scene);

  // 7. 建立玩家角色與跟隨寵物
  createPlayerCharacter(scene, new THREE.Vector3(-9, 0, -7));
  syncPlayerAppearanceFromUI();

  // 8. 建立從一個點移動到另一個點的路人與騎腳踏車的人
  scene.add(createMover('cyclist', new THREE.Vector3(-11, 0, -8), new THREE.Vector3(9, 0, -8), 0.22, 0xffbe0b));
  scene.add(createMover('cyclist', new THREE.Vector3(8, 0, -4), new THREE.Vector3(2, 0, 7), 0.2, 0x3a86ff));
  scene.add(createMover('walker', new THREE.Vector3(-2, 0, 7), new THREE.Vector3(-9, 0, -3), 0.15, 0xfb5607));
  scene.add(createMover('walker', new THREE.Vector3(-4.5, 0, 9.5), new THREE.Vector3(4.5, 0, 9.5), 0.18, 0x8338ec));
}

// 更新玩家移動、寵物跟隨與集章圓圈感應
function updatePlayerAndSpots(deltaTime, onEnterSpot) {
  if (!playerRig.group) return;
  const time = performance.now() * 0.008;

  // 若玩家正在往目標點移動
  if (playerRig.isMoving && playerRig.targetPos) {
    const current = playerRig.group.position;
    const toTarget = new THREE.Vector3().subVectors(playerRig.targetPos, current);
    toTarget.y = 0;
    const dist = toTarget.length();
    const moveSpeed = 5.5 * deltaTime;

    if (dist <= moveSpeed || dist < 0.08) {
      // 抵達目標點
      current.x = playerRig.targetPos.x;
      current.z = playerRig.targetPos.z;
      playerRig.isMoving = false;
      playerRig.leftLeg.rotation.x = 0;
      playerRig.rightLeg.rotation.x = 0;
    } else {
      // 朝目標移動並轉向
      toTarget.normalize();
      current.x += toTarget.x * moveSpeed;
      current.z += toTarget.z * moveSpeed;
      playerRig.group.lookAt(current.x + toTarget.x, current.y, current.z + toTarget.z);
      // 走路擺腳動畫
      playerRig.leftLeg.rotation.x = Math.sin(time * 2.0) * 0.55;
      playerRig.rightLeg.rotation.x = -Math.sin(time * 2.0) * 0.55;
    }
  }

  // 更新跟隨的小寵物位置（平滑追隨在玩家後方側邊）
  if (playerRig.petGroup && playerRig.petGroup.visible) {
    const desiredPetPos = new THREE.Vector3(
      playerRig.group.position.x + 1.0,
      0,
      playerRig.group.position.z + 0.9
    );
    playerRig.petGroup.position.lerp(desiredPetPos, Math.min(1, deltaTime * 5));
    playerRig.petGroup.position.y = Math.abs(Math.sin(time * 1.4)) * 0.14;
    playerRig.petGroup.lookAt(playerRig.group.position.x, 0, playerRig.group.position.z);
  }

  // 檢查玩家是否走進任一集章點的圓圈範圍
  stampSpots.forEach((spot) => {
    const dx = playerRig.group.position.x - spot.x;
    const dz = playerRig.group.position.z - spot.z;
    const distance = Math.hypot(dx, dz);

    // 當玩家走進圓圈內且尚未完成集章時觸發闖關
    if (distance <= spot.radius * 0.85 && !spot.completed) {
      if (typeof onEnterSpot === 'function') {
        onEnterSpot(spot);
      }
    }
  });
}

// 每幀更新所有路人與腳踏車的移動位置與肢體/輪胎動畫
function updateMovers(deltaTime) {
  // 取得目前經過的時間用於週期性擺動
  const time = performance.now() * 0.008;

  // 逐一更新每個移動角色
  movers.forEach((m) => {
    // 根據速度與方向更新進度值
    m.progress += m.speed * deltaTime * m.direction;

    // 如果到達終點（進度 >= 1），反轉方向回頭走
    if (m.progress >= 1) {
      m.progress = 1;
      m.direction = -1;
      m.mesh.lookAt(m.start);
    } else if (m.progress <= 0) {
      // 如果回到起點（進度 <= 0），再次朝終點前進
      m.progress = 0;
      m.direction = 1;
      m.mesh.lookAt(m.end);
    }

    // 使用線性插值計算目前在起點與終點之間的精確座標
    m.mesh.position.lerpVectors(m.start, m.end, m.progress);

    // 如果是步行者，讓雙腳前後交替擺動
    if (m.type === 'walker') {
      m.leftLeg.rotation.x = Math.sin(time * 1.5) * 0.5;
      m.rightLeg.rotation.x = -Math.sin(time * 1.5) * 0.5;
    } else if (m.type === 'cyclist') {
      // 如果是腳踏車騎士，讓前後輪往前滾動
      if (m.frontWheel && m.backWheel) {
        m.frontWheel.rotation.x += deltaTime * 8;
        m.backWheel.rotation.x += deltaTime * 8;
      }
    }
  });
}