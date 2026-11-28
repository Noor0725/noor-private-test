// Native port of the CRT Mac Reveal scene. The case, bezel, pedestal, switch,
// vents, plastic grain and decal positions use the supplied model dimensions.
export function createCrtModel(THREE,renderer,scene,screenMaterial,redraw) {
  function roundedBox(w, h, d, r) {
    var radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
    var shape = new THREE.Shape();
    var x = -w / 2;
    var y = -h / 2;
    shape.moveTo(x + radius, y);
    shape.lineTo(x + w - radius, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + radius);
    shape.lineTo(x + w, y + h - radius);
    shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    shape.lineTo(x + radius, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    var bevel = Math.min(0.028, d * 0.16, radius * 0.6);
    var geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.004, d - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 10,
      steps: 1
    });
    geometry.center();
    return geometry;
  }

  function makeShadowTexture() {
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext("2d");
    var gradient = ctx.createRadialGradient(256, 256, 8, 256, 256, 252);
    gradient.addColorStop(0, "rgba(74, 58, 60, 0.5)");
    gradient.addColorStop(0.4, "rgba(74, 58, 60, 0.24)");
    gradient.addColorStop(0.72, "rgba(74, 58, 60, 0.07)");
    gradient.addColorStop(1, "rgba(74, 58, 60, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
    var texture = new THREE.CanvasTexture(c);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  function makeSeededRandom(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  function makePlasticAlbedo() {
    var SIZE = 1024;
    var c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    var ctx = c.getContext("2d");
    var rand = makeSeededRandom(0x51f3a7);

    ctx.fillStyle = "#efe8db";
    ctx.fillRect(0, 0, SIZE, SIZE);

    for (var i = 0; i < 30; i++) {
      var x = rand() * SIZE;
      var y = rand() * SIZE;
      var r = 60 + rand() * 260;
      var warm = rand() > 0.28;
      var tint = warm ? "176, 142, 86" : "108, 98, 86";
      var alpha = (0.016 + rand() * 0.038).toFixed(3);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oy = -1; oy <= 1; oy++) {
          var gx = x + ox * SIZE;
          var gy = y + oy * SIZE;
          var grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
          grad.addColorStop(0, "rgba(" + tint + ", " + alpha + ")");
          grad.addColorStop(0.6, "rgba(" + tint + ", " + (alpha * 0.45).toFixed(3) + ")");
          grad.addColorStop(1, "rgba(" + tint + ", 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
        }
      }
    }

    var img = ctx.getImageData(0, 0, SIZE, SIZE);
    var data = img.data;
    for (var p = 0; p < data.length; p += 4) {
      var grain = (rand() - 0.5) * 8;
      data[p] = Math.min(255, Math.max(0, data[p] + grain));
      data[p + 1] = Math.min(255, Math.max(0, data[p + 1] + grain * 0.94));
      data[p + 2] = Math.min(255, Math.max(0, data[p + 2] + grain * 0.84));
    }
    ctx.putImageData(img, 0, 0);

    for (var s = 0; s < 1600; s++) {
      var sx = rand() * SIZE;
      var sy = rand() * SIZE;
      var size = 0.5 + rand() * 1.7;
      var speck = (0.02 + rand() * 0.055).toFixed(3);
      ctx.fillStyle = rand() > 0.22
        ? "rgba(72, 58, 42, " + speck + ")"
        : "rgba(255, 252, 240, " + (speck * 1.8).toFixed(3) + ")";
      ctx.fillRect(sx, sy, size, size);
    }

    ctx.lineCap = "round";
    for (var k = 0; k < 44; k++) {
      var ax = rand() * SIZE;
      var ay = rand() * SIZE;
      var len = 8 + rand() * 62;
      var angle = rand() * Math.PI * 2;
      ctx.strokeStyle = rand() > 0.3
        ? "rgba(86, 68, 46, " + (0.02 + rand() * 0.045).toFixed(3) + ")"
        : "rgba(255, 252, 238, " + (0.04 + rand() * 0.05).toFixed(3) + ")";
      ctx.lineWidth = 0.4 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + Math.cos(angle) * len, ay + Math.sin(angle) * len * 0.32);
      ctx.stroke();
    }

    var texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function makePlasticNormal() {
    var SIZE = 512;
    var c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    var ctx = c.getContext("2d");
    var rand = makeSeededRandom(0x9b21c3);

    ctx.fillStyle = "#7f7f7f";
    ctx.fillRect(0, 0, SIZE, SIZE);

    for (var i = 0; i < 420; i++) {
      var x = rand() * SIZE;
      var y = rand() * SIZE;
      var r = 3 + rand() * 42;
      var lift = rand() > 0.5 ? 255 : 0;
      var alpha = 0.05 + rand() * 0.14;
      for (var ox = -1; ox <= 1; ox++) {
        for (var oy = -1; oy <= 1; oy++) {
          var gx = x + ox * SIZE;
          var gy = y + oy * SIZE;
          var grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
          grad.addColorStop(0, "rgba(" + lift + ", " + lift + ", " + lift + ", " + alpha.toFixed(3) + ")");
          grad.addColorStop(1, "rgba(" + lift + ", " + lift + ", " + lift + ", 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
        }
      }
    }

    ctx.lineCap = "round";
    for (var k = 0; k < 44; k++) {
      var ax = rand() * SIZE;
      var ay = rand() * SIZE;
      var len = 10 + rand() * 70;
      var angle = rand() * Math.PI * 2;
      ctx.strokeStyle = rand() > 0.5
        ? "rgba(190, 190, 190, " + (0.16 + rand() * 0.22).toFixed(3) + ")"
        : "rgba(70, 70, 70, " + (0.14 + rand() * 0.2).toFixed(3) + ")";
      ctx.lineWidth = 0.6 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + Math.cos(angle) * len, ay + Math.sin(angle) * len * 0.3);
      ctx.stroke();
    }

    var heightImage = ctx.getImageData(0, 0, SIZE, SIZE);
    var height = heightImage.data;
    for (var p = 0; p < height.length; p += 4) {
      var grain = (rand() - 0.5) * 12;
      height[p] = Math.min(255, Math.max(0, height[p] + grain));
    }

    var out = ctx.createImageData(SIZE, SIZE);
    for (var y2 = 0; y2 < SIZE; y2++) {
      var yUp = (y2 - 1 + SIZE) % SIZE;
      var yDown = (y2 + 1) % SIZE;
      for (var x2 = 0; x2 < SIZE; x2++) {
        var xLeft = (x2 - 1 + SIZE) % SIZE;
        var xRight = (x2 + 1) % SIZE;
        var hl = height[(y2 * SIZE + xLeft) * 4];
        var hr = height[(y2 * SIZE + xRight) * 4];
        var hu = height[(yUp * SIZE + x2) * 4];
        var hd = height[(yDown * SIZE + x2) * 4];
        var nx = (hl - hr) / 255 * 2.6;
        var ny = (hd - hu) / 255 * 2.6;
        var nz = 1;
        var len = Math.sqrt(nx * nx + ny * ny + 1);
        var q = (y2 * SIZE + x2) * 4;
        out.data[q] = Math.round((nx / len * 0.5 + 0.5) * 255);
        out.data[q + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
        out.data[q + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
        out.data[q + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);

    var texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function makePlasticRoughness() {
    var SIZE = 512;
    var c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    var ctx = c.getContext("2d");
    var rand = makeSeededRandom(0x2f7d19);

    ctx.fillStyle = "#a2a2a2";
    ctx.fillRect(0, 0, SIZE, SIZE);

    for (var i = 0; i < 90; i++) {
      var x = rand() * SIZE;
      var y = rand() * SIZE;
      var r = 14 + rand() * 120;
      var dusty = rand() > 0.42;
      var tone = dusty ? "214, 214, 214" : "112, 112, 112";
      var alpha = (0.05 + rand() * 0.12).toFixed(3);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oy = -1; oy <= 1; oy++) {
          var gx = x + ox * SIZE;
          var gy = y + oy * SIZE;
          var grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
          grad.addColorStop(0, "rgba(" + tone + ", " + alpha + ")");
          grad.addColorStop(1, "rgba(" + tone + ", 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
        }
      }
    }

    var img = ctx.getImageData(0, 0, SIZE, SIZE);
    var data = img.data;
    for (var p = 0; p < data.length; p += 4) {
      var grain = (rand() - 0.5) * 14;
      var value = Math.min(255, Math.max(0, data[p] + grain));
      data[p] = value;
      data[p + 1] = value;
      data[p + 2] = value;
    }
    ctx.putImageData(img, 0, 0);

    var texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function makeStudioEnvironment() {
    var c = document.createElement("canvas");
    c.width = 1024;
    c.height = 512;
    var ctx = c.getContext("2d");

    var sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#fff5e4");
    sky.addColorStop(0.28, "#c8b9a4");
    sky.addColorStop(0.5, "#544b43");
    sky.addColorStop(0.72, "#211d1a");
    sky.addColorStop(1, "#0c0b0a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);

    var key = ctx.createRadialGradient(320, 132, 4, 320, 132, 210);
    key.addColorStop(0, "rgba(255, 253, 246, 1)");
    key.addColorStop(0.34, "rgba(255, 243, 216, 0.72)");
    key.addColorStop(1, "rgba(255, 240, 205, 0)");
    ctx.fillStyle = key;
    ctx.fillRect(20, 0, 600, 380);

    var fill = ctx.createRadialGradient(812, 158, 4, 812, 158, 190);
    fill.addColorStop(0, "rgba(183, 208, 255, 0.82)");
    fill.addColorStop(0.42, "rgba(173, 199, 250, 0.34)");
    fill.addColorStop(1, "rgba(173, 199, 250, 0)");
    ctx.fillStyle = fill;
    ctx.fillRect(570, 0, 454, 380);

    var rim = ctx.createLinearGradient(0, 40, 0, 180);
    rim.addColorStop(0, "rgba(210, 229, 255, 0)");
    rim.addColorStop(0.5, "rgba(210, 229, 255, 0.42)");
    rim.addColorStop(1, "rgba(210, 229, 255, 0)");
    ctx.fillStyle = rim;
    ctx.fillRect(120, 40, 780, 140);

    var bounce = ctx.createRadialGradient(512, 486, 10, 512, 486, 300);
    bounce.addColorStop(0, "rgba(255, 186, 128, 0.24)");
    bounce.addColorStop(1, "rgba(255, 186, 128, 0)");
    ctx.fillStyle = bounce;
    ctx.fillRect(120, 300, 780, 212);

    var texture = new THREE.CanvasTexture(c);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.encoding = THREE.sRGBEncoding;
    try {
      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      var target = pmrem.fromEquirectangular(texture);
      pmrem.dispose();
      texture.dispose();
      return target.texture;
    } catch (error) {
      return texture;
    }
  }


  const plasticAlbedo = makePlasticAlbedo();
  const plasticNormal = makePlasticNormal();
  const plasticRoughness = makePlasticRoughness();
  const studioEnvironment = makeStudioEnvironment();
  function plasticMaterial(color, options) {
    options = options || {};
    var normal = options.normal == null ? 0.4 : options.normal;
    return new THREE.MeshPhysicalMaterial({
      color: color,
      map: plasticAlbedo,
      normalMap: plasticNormal,
      normalScale: new THREE.Vector2(normal, normal),
      roughnessMap: plasticRoughness,
      roughness: options.roughness == null ? 1 : options.roughness,
      metalness: options.metalness == null ? 0.02 : options.metalness,
      clearcoat: options.clearcoat == null ? 0.14 : options.clearcoat,
      clearcoatRoughness: options.clearcoatRoughness == null ? 0.5 : options.clearcoatRoughness,
      envMap: studioEnvironment,
      envMapIntensity: options.env == null ? 0.15 : options.env
    });
  }


  const mat = {
    shellWarm: plasticMaterial(0xcfc8b8),
    bezel: plasticMaterial(0xc2bbad),
    trim: plasticMaterial(0xa39e93, {metalness:0.28}),
    key: plasticMaterial(0xcfc8b8),
    recess: plasticMaterial(0x555550)
  };
  const powerGlyphMaterial = new THREE.MeshBasicMaterial({color:0x51514a});
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.014,12,10),new THREE.MeshBasicMaterial({color:0x78924c}));
  var machine = new THREE.Group();
  machine.position.y = 0.04;
  var BASE_YAW = -0.18;
  machine.rotation.y = BASE_YAW;
  scene.add(machine);

  var crtDrop = new THREE.Group();
  machine.add(crtDrop);

  var STAND_TOP_Y = 0.24;
  // Same plastic as the CRT body (`shellWarm`) so pedestal reads as one piece.
  var base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.08, 48), mat.shellWarm);
  base.position.set(0, 0.04, -0.12);
  crtDrop.add(base);

  var standRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 10, 48), mat.shellWarm);
  standRing.rotation.x = Math.PI / 2;
  standRing.position.set(0, 0.078, -0.12);
  crtDrop.add(standRing);

  var foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.1, 24), mat.shellWarm);
  foot.position.set(0, 0.12, -0.12);
  crtDrop.add(foot);

  var standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 20), mat.shellWarm);
  standNeck.position.set(0, 0.19, -0.12);
  crtDrop.add(standNeck);

  var standPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), mat.shellWarm);
  standPlate.position.set(0, 0.23, -0.12);
  crtDrop.add(standPlate);

  var monitorPivot = new THREE.Group();
  monitorPivot.position.set(0, STAND_TOP_Y, -0.12);
  var MONITOR_TILT = -0.04;
  monitorPivot.rotation.x = MONITOR_TILT;
  crtDrop.add(monitorPivot);

  var monitor = new THREE.Mesh(roundedBox(2.24, 1.78, 1.68, 0.1), mat.shellWarm);
  monitor.position.set(0, 0.88, -0.1);
  monitorPivot.add(monitor);

  var bezel = new THREE.Mesh(roundedBox(1.92, 1.48, 0.11, 0.048), mat.bezel);
  bezel.position.set(0, 0.92, 0.73);
  monitorPivot.add(bezel);

  var recess = new THREE.Mesh(roundedBox(1.5, 1.1, 0.055, 0.038), mat.recess);
  recess.position.set(0, 0.98, 0.78);
  monitorPivot.add(recess);

  var screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.98), screenMaterial);
  screenMesh.position.set(0, 0.98, 0.81);
  monitorPivot.add(screenMesh);

  var powerButton = new THREE.Group();
  powerButton.position.set(0.74, 0.3, 0.79);
  monitorPivot.add(powerButton);

  var powerRing = new THREE.Mesh(roundedBox(0.12, 0.12, 0.018, 0.018), mat.trim);
  powerRing.position.z = 0.004;
  powerButton.add(powerRing);

  var powerCap = new THREE.Mesh(roundedBox(0.092, 0.092, 0.028, 0.014), mat.key);
  powerCap.position.z = 0.016;
  powerButton.add(powerCap);

  var powerGlyph = new THREE.Group();
  powerGlyph.position.z = 0.034;
  powerButton.add(powerGlyph);

  var powerGlyphRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.018, 0.003, 8, 24),
    powerGlyphMaterial
  );
  powerGlyph.add(powerGlyphRing);

  var powerGlyphBar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.004), powerGlyphMaterial);
  powerGlyphBar.position.y = 0.026;
  powerGlyph.add(powerGlyphBar);

  led.position.set(0.1, 0, 0.03);
  led.scale.set(1, 1, 1);
  powerButton.add(led);

  function makeBrightnessSunTexture() {
    var c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    var ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(70,70,66,0.7)";
    ctx.fillStyle = "rgba(70,70,66,0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(64, 64, 18, 0, Math.PI * 2);
    ctx.fill();
    for (var ray = 0; ray < 8; ray++) {
      var a = (ray / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 28);
      ctx.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
      ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  var brightnessIcon = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 0.14),
    new THREE.MeshBasicMaterial({
      map: makeBrightnessSunTexture(),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  brightnessIcon.position.set(-0.74, 0.3, 0.8);
  brightnessIcon.renderOrder = 5;
  monitorPivot.add(brightnessIcon);

  var monitorVentGeometry = new THREE.BoxGeometry(0.014, 0.018, 0.22);
  var monitorVents = new THREE.InstancedMesh(monitorVentGeometry, mat.recess, 16);
  var monitorVentMatrix = new THREE.Matrix4();
  var monitorVentIndex = 0;
  for (var ventSide = -1; ventSide <= 1; ventSide += 2) {
    for (var ventIndex = 0; ventIndex < 5; ventIndex++) {
      monitorVentMatrix.makeTranslation(ventSide * 1.12, 0.55 + ventIndex * 0.14, -0.2);
      monitorVents.setMatrixAt(monitorVentIndex++, monitorVentMatrix);
    }
  }
  for (var topVent = 0; topVent < 6; topVent++) {
    monitorVentMatrix.makeTranslation(-0.4 + topVent * 0.16, 1.72, -0.15);
    monitorVents.setMatrixAt(monitorVentIndex++, monitorVentMatrix);
  }
  monitorVents.instanceMatrix.needsUpdate = true;
  monitorPivot.add(monitorVents);


  const stickers=[
   ['fries', 0.22, 0.22, -0.52, 1.48, 0.83, -0.08],
   ['claude', 0.19, 0.19, 1.04, 0.46, 0.83, -0.05],
   ['burger', 0.34, 0.455, -0.82, 1.05, 0.82, 0.12],
   ['cola', 0.3, 0.3, 0.82, 1.08, 0.82, -0.1]
  ];
  const loader = new THREE.TextureLoader();
  for (const [name,w,h,x,y,z,angle] of stickers) {
   const texture=loader.load(new URL('./stickers/'+name+'.webp',import.meta.url).href,redraw);
   texture.encoding=THREE.sRGBEncoding;
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,alphaTest:.05}));
   mesh.position.set(x,y,z);mesh.rotation.z=angle;monitorPivot.add(mesh);
  }
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(6.4,4.4),new THREE.MeshBasicMaterial({map:makeShadowTexture(),transparent:true,opacity:.65,depthWrite:false}));
  ground.rotation.x=-Math.PI/2;ground.position.set(.1,0,.4);scene.add(ground);
  return { machine,monitorPivot,screenMesh,led,powerButton };
}
