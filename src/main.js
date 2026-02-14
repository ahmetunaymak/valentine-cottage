const BASE_WIDTH = 640;
const BASE_HEIGHT = 360;

// ==========================================
//           SCENE 1: OUTSIDE
// ==========================================
// ==========================================
//           SCENE 1: OUTSIDE
// ==========================================
// ==========================================
//           SCENE 1: OUTSIDE
// ==========================================
class OutsideScene extends Phaser.Scene {
  constructor() {
    super({ key: 'OutsideScene' });
  }

  init(data) {
    this.player = null;
    this.joystickBase = null;
    this.joystickThumb = null;
    this.joystickPointer = null;
    this.joystickRadius = 30;
    this.playerSpeed = 150;

    this.spawnAtDoor = data && data.spawnAtDoor; 

    this.msgBubble = {
      bg: null,
      text: null,
      btnNext: null,
      btnClose: null,
      btnOpt1: null,
      btnOpt2: null,
      visible: false
    };

    this.interactables = [];
    this.isInteracting = false;
    this.activeInteractable = null;
    this.dialogueIndex = 0;
    this.currentLines = [];
    this.currentOptions = [];
    
    this.lastTriggeredInteractable = null; 
    this.currentInteractionData = null; 
  }

  preload() {
    this.load.image('outside-map', 'assets/map/outside-map.png');
    this.load.spritesheet('player', 'assets/player/player.png', { frameWidth: 32, frameHeight: 32 });
    this.load.image('sign', 'assets/props/sign.png');
  }

  create() {
    this.cameras.main.setBackgroundColor('#87ceeb');
    this.add.image(640, 360, 'outside-map').setDepth(-10);

    const cottageZone = this.add.zone(930, 620, 120, 150);
    this.physics.world.enable(cottageZone);

    // [UPDATED] - Sign Creation
    // 1. Create the image
    const sign = this.add.image(470, 210, 'sign');
    
    // 2. Force it to be small (60x60 pixels)
    sign.setDisplaySize(60, 60);
    
    // 3. Add Physics
    this.physics.add.existing(sign, true); // true = static (immovable)
    
    // 4. Update the physics body to match the new small visual size
    if (sign.body) {
        sign.body.updateFromGameObject();
    }
    
    // 5. Set depth
    sign.setDepth(sign.y); 

    let startX = this.scale.width / 2; 
    let startY = this.scale.height / 2; 

    if (this.spawnAtDoor) {
        startX = 930;
        startY = 650; 
        this.lastTriggeredInteractable = cottageZone; 
    }

    this.player = this.physics.add.sprite(startX, startY, 'player', 0);
    this.player.setCollideWorldBounds(true);
    this.player.setScale(2);
    this.player.body.setSize(16, 16);
    this.player.body.setOffset(8, 16);
    this.player.setDepth(this.player.y);

    // Collision so player can't walk through the sign
    this.physics.add.collider(this.player, sign);

    this.physics.world.setBounds(0, 0, 1280, 720);
    this.cameras.main.setBounds(0, 0, 1280, 720);
    this.cameras.main.startFollow(this.player, true, 0.05, 0.05);

    this.anims.create({ key: 'idle', frames: [{ key: 'player', frame: 0 }], frameRate: 20 });
    this.anims.create({ key: 'walk', frames: this.anims.generateFrameNumbers('player', { start: 1, end: 4 }), frameRate: 10, repeat: -1 });

    const joystickX = 60, joystickY = this.scale.height - 60;
    this.joystickBase = this.add.circle(joystickX, joystickY, this.joystickRadius, 0x000000, 0.25).setScrollFactor(0).setDepth(2000);
    this.joystickThumb = this.add.circle(joystickX, joystickY, 18, 0xffffff, 0.6).setScrollFactor(0).setDepth(2001);

    this.createInteractionUI();

    this.input.on('pointerdown', (pointer) => {
      const screenX = pointer.x;
      const screenY = pointer.y;

      const isHit = (obj) => {
        if (!obj.visible) return false;
        const padding = 10;
        const halfW = obj.width / 2 + padding;
        const halfH = obj.height / 2 + padding;
        return (screenX > obj.x - halfW && screenX < obj.x + halfW &&
          screenY > obj.y - halfH && screenY < obj.y + halfH);
      };

      if (this.msgBubble.visible) {
        if (this.isInteracting) {
          if (isHit(this.msgBubble.btnOpt1)) {
            if (this.currentOptions[0]) this.handleChoice(this.currentOptions[0]);
            return;
          }
          if (isHit(this.msgBubble.btnOpt2)) {
            if (this.currentOptions[1]) this.handleChoice(this.currentOptions[1]);
            return;
          }
          if (isHit(this.msgBubble.btnNext)) {
            this.advanceDialogue(); 
            return;
          }
          if (isHit(this.msgBubble.btnClose)) {
            this.endInteraction();
            return;
          }
          return;
        } 
      }
      
      if (!this.isInteracting && this.activeInteractable) {
          if (screenX > 320 - 200 && screenX < 320 + 200 && 
              screenY > 80 - 50 && screenY < 80 + 50) {
              this.startInteraction(this.activeInteractable);
              return; 
          }
      }

      if (!this.isInteracting) {
        const dx = screenX - this.joystickBase.x;
        const dy = screenY - this.joystickBase.y;
        if (Math.sqrt(dx * dx + dy * dy) <= this.joystickRadius * 2) {
          this.joystickPointer = pointer;
        }
      }
    });

    this.input.on('pointerup', () => {
      this.joystickPointer = null;
      this.joystickThumb.x = this.joystickBase.x;
      this.joystickThumb.y = this.joystickBase.y;
      this.player.body.setVelocity(0);
      this.player.anims.play('idle');
    });

    this.interactables = [
      {
        target: sign, 
        radius: 80,
        label: "Follow the road to the cottage!",
        interaction: null 
      },
      {
        target: cottageZone,
        radius: 100,
        label: "[ Go inside? ]",
        interaction: {
          type: "choice",
          prompt: "It feels warm inside. What do you do?",
          options: [
            { text: "Stay Outside", next: null },
            { text: "Go Inside", scene: "InsideScene" }
          ]
        }
      }
    ];
  }

  update() {
    if (this.isInteracting) {
      this.player.body.setVelocity(0);
      this.player.anims.play('idle');
      return;
    }

    this.player.setDepth(this.player.y);

    if (this.joystickPointer && this.joystickPointer.isDown) {
      const screenX = this.joystickPointer.x;
      const screenY = this.joystickPointer.y;
      const dx = screenX - this.joystickBase.x;
      const dy = screenY - this.joystickBase.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const maxDistance = this.joystickRadius;

      let forceX = dx;
      let forceY = dy;

      if (distance > maxDistance) {
        forceX = (dx / distance) * maxDistance;
        forceY = (dy / distance) * maxDistance;
      }

      this.joystickThumb.x = this.joystickBase.x + forceX;
      this.joystickThumb.y = this.joystickBase.y + forceY;

      this.player.body.setVelocity((forceX / maxDistance) * this.playerSpeed, (forceY / maxDistance) * this.playerSpeed);
      this.player.anims.play('walk', true);
      this.player.setFlipX(forceX < 0);
    }

    this.checkProximity();
  }

  checkProximity() {
    if (this.isInteracting) return;

    let closest = null;
    let minDistance = Infinity;

    this.interactables.forEach(item => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, item.target.x, item.target.y);
      if (dist <= item.radius && dist < minDistance) {
        minDistance = dist;
        closest = item;
      }
    });

    if (closest) {
      if (this.activeInteractable !== closest) {
        this.activeInteractable = closest;
        this.setBubbleVisible(true);
        this.msgBubble.text.setText(closest.label);
        this.toggleButtons(false);
      }

      if (closest.auto) {
        if (this.lastTriggeredInteractable !== closest) {
           this.lastTriggeredInteractable = closest;
           this.startInteraction(closest);
        }
      }
    } else {
      this.setBubbleVisible(false);
      this.activeInteractable = null;
      this.lastTriggeredInteractable = null; 
    }
  }

  createInteractionUI() {
    const fix = (obj) => {
      obj.setScrollFactor(0).setDepth(3000).setVisible(false);
      return obj;
    };
    const bg = this.add.graphics();
    bg.fillStyle(0xFFFFFF, 0.95);
    bg.lineStyle(2, 0x000000, 1);
    bg.fillRoundedRect(320 - 200, 80 - 50, 400, 100, 15);
    bg.strokeRoundedRect(320 - 200, 80 - 50, 400, 100, 15);
    this.msgBubble.bg = fix(bg);

    const text = this.add.text(320, 70, "", {
      fontFamily: 'Arial', fontSize: '18px', color: '#000000', align: 'center',
      wordWrap: { width: 380 }
    }).setOrigin(0.5);
    this.msgBubble.text = fix(text);

    const createBtn = (x, y, label, color) => {
      const btn = this.add.text(x, y, label, {
        fontSize: '14px', backgroundColor: color, padding: { x: 10, y: 5 }, color: '#fff', fontStyle: 'bold'
      }).setOrigin(0.5);
      return fix(btn);
    };
    this.msgBubble.btnNext = createBtn(320 + 150, 80 + 30, "NEXT >", '#228B22');
    this.msgBubble.btnClose = createBtn(320 + 150, 80 - 60, "X", '#FF4500');
    this.msgBubble.btnOpt1 = createBtn(320 - 100, 80 + 30, "Yes", '#4682B4');
    this.msgBubble.btnOpt2 = createBtn(320 + 100, 80 + 30, "No", '#4682B4');
  }

  setBubbleVisible(visible) {
    this.msgBubble.visible = visible;
    this.msgBubble.bg.setVisible(visible);
    this.msgBubble.text.setVisible(visible);

    if (!visible) {
      this.msgBubble.btnNext.setVisible(false);
      this.msgBubble.btnClose.setVisible(false);
      this.msgBubble.btnOpt1.setVisible(false);
      this.msgBubble.btnOpt2.setVisible(false);
    }
  }

  startInteraction(interactableOrData, fromChain = false) {
    let data = interactableOrData.interaction ? interactableOrData.interaction : interactableOrData;
    
    if (!data || (this.isInteracting && !fromChain)) return;
    
    this.currentInteractionData = data;
    this.isInteracting = true;
    this.dialogueIndex = 0;
    
    this.setBubbleVisible(true);

    if (data.type === "dialogue") {
      this.currentLines = data.lines;
      this.showLine(0);
    } else if (data.type === "choice") {
      this.showChoice(data);
    }
  }

  showLine(index) {
    this.msgBubble.text.setText(this.currentLines[index]);
    const isLast = index === this.currentLines.length - 1;
    this.toggleButtons(true);
    this.msgBubble.btnOpt1.setVisible(false);
    this.msgBubble.btnOpt2.setVisible(false);
    this.msgBubble.btnNext.setVisible(!isLast);
    this.msgBubble.btnClose.setVisible(isLast);
  }

  showChoice(data) {
    this.msgBubble.text.setText(data.prompt);
    this.currentOptions = data.options;
    this.toggleButtons(true);
    this.msgBubble.btnNext.setVisible(false);
    this.msgBubble.btnClose.setVisible(false);
    this.msgBubble.btnOpt1.setVisible(true);
    this.msgBubble.btnOpt1.setText(data.options[0].text);
    this.msgBubble.btnOpt2.setVisible(true);
    this.msgBubble.btnOpt2.setText(data.options[1].text);
  }

  handleChoice(optionData) {
    if (optionData.scene) {
      if (optionData.scene === 'InsideScene') {
          this.scene.start('InsideScene');
      } else {
          this.scene.start(optionData.scene);
      }
      return;
    }
    if (optionData.next) {
      this.currentLines = optionData.next;
      this.dialogueIndex = 0;
      this.showLine(0);
    } else {
      this.endInteraction();
    }
  }

  advanceDialogue() {
    this.dialogueIndex++;
    if (this.dialogueIndex < this.currentLines.length) {
      this.showLine(this.dialogueIndex);
    } else {
      if (this.currentInteractionData && this.currentInteractionData.chain) {
          this.startInteraction(this.currentInteractionData.chain, true);
      } else {
          this.endInteraction();
      }
    }
  }

  endInteraction() {
    this.isInteracting = false;
    this.setBubbleVisible(false);
    this.currentInteractionData = null;
    if (this.joystickThumb) {
      this.joystickThumb.x = this.joystickBase.x;
      this.joystickThumb.y = this.joystickBase.y;
    }
  }

  toggleButtons(visible) {
    this.msgBubble.btnNext.setVisible(visible);
    this.msgBubble.btnClose.setVisible(visible);
    this.msgBubble.btnOpt1.setVisible(visible);
    this.msgBubble.btnOpt2.setVisible(visible);
  }
}

// ==========================================
//           SCENE 2: INSIDE
// ==========================================
class InsideScene extends Phaser.Scene {
  constructor() {
    super({ key: 'InsideScene' });
  }

  init() {
    this.player = null;
    this.joystickBase = null;
    this.joystickThumb = null;
    this.joystickPointer = null;
    this.joystickRadius = 30;
    this.playerSpeed = 150;

    this.msgBubble = {
      bg: null,
      text: null,
      btnNext: null,
      btnClose: null,
      btnOpt1: null,
      btnOpt2: null,
      visible: false
    };

    this.interactables = [];
    this.isInteracting = false;
    this.activeInteractable = null;
    
    // Interaction State
    this.currentInteractionData = null; // New: stores current interaction block
    this.dialogueIndex = 0;
    this.currentLines = [];
    this.currentOptions = [];
    this.walls = null;

    this.lastTriggeredInteractable = null;
  }

  preload() {
    this.load.image('inside-map', 'assets/map/cottage-inside.png');
    this.load.spritesheet('player', 'assets/player/player.png', { frameWidth: 32, frameHeight: 32 });
    // [NEW] Load Tuna Image
    this.load.image('tuna', 'assets/player/tuna.png');
  }

  create() {
    // 1. Background
    this.add.image(320, 180, 'inside-map').setDepth(-10);

    // 2. Invisible Zones & [NEW] Tuna
    const doorZone = this.add.zone(320, 350, 60, 40);
    const kitchenZone = this.add.zone(140, 300, 50, 50); 
    const flowerZone = this.add.zone(580, 310, 50, 50); 
    const fireZone = this.add.zone(480, 120, 80, 60);    
    const bearZone = this.add.zone(580, 230, 50, 50);    

    // [NEW] Place Tuna at Top Center
    // Top wall is at y=60 height 120 (ends ~120). Tuna should be below that.
    const tuna = this.add.image(260, 80, 'tuna');
    tuna.setDisplaySize(88, 88);
    const tunaZone = this.add.zone(260, 100, 60, 60);

    // 3. Collision Walls
    this.createWalls();

    // 4. Player
    this.player = this.physics.add.sprite(320, 300, 'player', 0);
    this.player.setCollideWorldBounds(true);
    this.player.setScale(2);
    this.player.body.setSize(16, 16);
    this.player.body.setOffset(8, 16);
    this.player.setDepth(10);
    this.physics.add.collider(this.player, this.walls);

    // 5. Joystick
    const joystickX = 60, joystickY = this.scale.height - 60;
    this.joystickBase = this.add.circle(joystickX, joystickY, this.joystickRadius, 0x000000, 0.25).setScrollFactor(0).setDepth(2000);
    this.joystickThumb = this.add.circle(joystickX, joystickY, 18, 0xffffff, 0.6).setScrollFactor(0).setDepth(2001);

    // 6. Interaction UI
    this.createInteractionUI();

    // 7. Data Registry
    this.interactables = [
      {
        target: doorZone,
        radius: 60,
        label: "[ Go outside? ]",
        interaction: {
          type: "choice",
          prompt: "Do you want to go back outside?",
          options: [
            { text: "Stay inside", next: null },
            { text: "Go outside", scene: "OutsideScene", data: { spawnAtDoor: true } }
          ]
        }
      },
      // [NEW] Tuna Interaction (Dialogue -> Choice)
      {
        target: tunaZone,
        radius: 80,
        label: "[ Talk to Tuna ]",
        auto: false, 
        interaction: {
          type: "dialogue",
          // The setup lines
          lines: [
            "Hey...", 
            "I have been waiting for this moment.",
            "Will you be my Valentine?"
          ],
          // The Chain: The "Trap" Choice (Both are Yes)
          chain: {
            type: "choice",
            prompt: "Accept his offer?",
            options: [
              { 
                text: "Yes!", 
                next: ["YAYYYYYYYYYYYYYYY!!!", "Best day ever!"] 
              },
              { 
                text: "Yes <3", 
                next: ["YAYYYYYYYYYYYYYYY!!!", "I knew you would say yes!"] 
              }
            ]
          }
        }
      },
      {
        target: kitchenZone,
        radius: 60,
        label: "",
        auto: true,
        interaction: {
          type: "dialogue",
          lines: ["The food smells really nice."]
        }
      },
      {
        target: flowerZone,
        radius: 60,
        label: "",
        auto: true,
        interaction: {
          type: "dialogue",
          lines: ["Aww… those are for me?"]
        }
      },
      {
        target: fireZone,
        radius: 60,
        label: "",
        auto: true,
        interaction: {
          type: "dialogue",
          lines: ["Nothing better than a cozy fireplace in a cozy cottage."]
        }
      },
      {
        target: bearZone,
        radius: 60,
        label: "",
        auto: true,
        interaction: {
          type: "dialogue",
          lines: ["We’ve come a long way together.", "I’ve had this little guy for almost twenty years."]
        }
      }
    ];

    // 8. Input Listener
    this.input.on('pointerdown', (pointer) => {
      const screenX = pointer.x;
      const screenY = pointer.y;

      const isHit = (obj) => {
        if (!obj.visible) return false;
        const padding = 10;
        const halfW = obj.width / 2 + padding;
        const halfH = obj.height / 2 + padding;
        return (screenX > obj.x - halfW && screenX < obj.x + halfW &&
          screenY > obj.y - halfH && screenY < obj.y + halfH);
      };

      if (this.msgBubble.visible) {
        if (this.isInteracting) {
          if (isHit(this.msgBubble.btnOpt1)) {
            if (this.currentOptions[0]) this.handleChoice(this.currentOptions[0]);
            return;
          }
          if (isHit(this.msgBubble.btnOpt2)) {
            if (this.currentOptions[1]) this.handleChoice(this.currentOptions[1]);
            return;
          }
          if (isHit(this.msgBubble.btnNext)) {
            this.advanceDialogue();
            return;
          }
          if (isHit(this.msgBubble.btnClose)) {
            this.endInteraction();
            return;
          }
          return;
        } else if (this.activeInteractable) {
          if (screenX > 320 - 200 && screenX < 320 + 200 &&
            screenY > 80 - 50 && screenY < 80 + 50) {
            this.startInteraction(this.activeInteractable);
            return;
          }
        }
      }

      if (!this.isInteracting) {
        const dx = screenX - this.joystickBase.x;
        const dy = screenY - this.joystickBase.y;
        if (Math.sqrt(dx * dx + dy * dy) <= this.joystickRadius * 2) {
          this.joystickPointer = pointer;
        }
      }
    });

    this.input.on('pointerup', () => {
      this.joystickPointer = null;
      this.joystickThumb.x = this.joystickBase.x;
      this.joystickThumb.y = this.joystickBase.y;
      this.player.body.setVelocity(0);
      this.player.anims.play('idle');
    });
  }

  createWalls() {
    this.walls = this.physics.add.staticGroup();
    const addWall = (x, y, w, h) => {
      const wall = this.add.rectangle(x, y, w, h, 0xff0000, 0); 
      this.physics.add.existing(wall, true);
      this.walls.add(wall);
    };

    addWall(320, 60, 640, 120); 
    addWall(70, 85, 140, 170);
    addWall(570, 110, 140, 220);
    addWall(40, 265, 80, 190); 
    addWall(130, 335, 100, 50);
    addWall(580, 310, 60, 60);
    addWall(-10, 180, 20, 360); 
    addWall(650, 180, 20, 360);
    addWall(100, 365, 200, 10); 
    addWall(540, 365, 200, 10);
  }

  update() {
    if (this.isInteracting) {
      this.player.body.setVelocity(0);
      this.player.anims.play('idle');
      return;
    }

    if (this.joystickPointer && this.joystickPointer.isDown) {
      const screenX = this.joystickPointer.x;
      const screenY = this.joystickPointer.y;
      const dx = screenX - this.joystickBase.x;
      const dy = screenY - this.joystickBase.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const maxDistance = this.joystickRadius;

      let forceX = dx;
      let forceY = dy;

      if (distance > maxDistance) {
        forceX = (dx / distance) * maxDistance;
        forceY = (dy / distance) * maxDistance;
      }

      this.joystickThumb.x = this.joystickBase.x + forceX;
      this.joystickThumb.y = this.joystickBase.y + forceY;

      this.player.body.setVelocity((forceX / maxDistance) * this.playerSpeed, (forceY / maxDistance) * this.playerSpeed);
      this.player.anims.play('walk', true);
      this.player.setFlipX(forceX < 0);
    }

    this.checkProximity();
  }

  checkProximity() {
    if (this.isInteracting) return;

    let closest = null;
    let minDistance = Infinity;

    this.interactables.forEach(item => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, item.target.x, item.target.y);
      if (dist <= item.radius && dist < minDistance) {
        minDistance = dist;
        closest = item;
      }
    });

    if (closest) {
      if (this.activeInteractable !== closest) {
        this.activeInteractable = closest;
        this.setBubbleVisible(true);
        this.msgBubble.text.setText(closest.label);
        this.toggleButtons(false);
      }

      if (closest.auto) {
        if (this.lastTriggeredInteractable !== closest) {
          this.lastTriggeredInteractable = closest;
          this.startInteraction(closest);
        }
      }
    } else {
      this.setBubbleVisible(false);
      this.activeInteractable = null;
      this.lastTriggeredInteractable = null;
    }
  }

  createInteractionUI() {
    const fix = (obj) => {
      obj.setScrollFactor(0).setDepth(3000).setVisible(false);
      return obj;
    };
    const bg = this.add.graphics();
    bg.fillStyle(0xFFFFFF, 0.95);
    bg.lineStyle(2, 0x000000, 1);
    bg.fillRoundedRect(320 - 200, 80 - 50, 400, 100, 15);
    bg.strokeRoundedRect(320 - 200, 80 - 50, 400, 100, 15);
    this.msgBubble.bg = fix(bg);

    const text = this.add.text(320, 70, "", {
      fontFamily: 'Arial', fontSize: '18px', color: '#000000', align: 'center',
      wordWrap: { width: 380 }
    }).setOrigin(0.5);
    this.msgBubble.text = fix(text);

    const createBtn = (x, y, label, color) => {
      const btn = this.add.text(x, y, label, {
        fontSize: '14px', backgroundColor: color, padding: { x: 10, y: 5 }, color: '#fff', fontStyle: 'bold'
      }).setOrigin(0.5);
      return fix(btn);
    };
    this.msgBubble.btnNext = createBtn(320 + 150, 80 + 30, "NEXT >", '#228B22');
    this.msgBubble.btnClose = createBtn(320 + 150, 80 - 60, "X", '#FF4500');
    this.msgBubble.btnOpt1 = createBtn(320 - 100, 80 + 30, "Yes", '#4682B4');
    this.msgBubble.btnOpt2 = createBtn(320 + 100, 80 + 30, "No", '#4682B4');
  }

  setBubbleVisible(visible) {
    this.msgBubble.visible = visible;
    this.msgBubble.bg.setVisible(visible);
    this.msgBubble.text.setVisible(visible);

    if (!visible) {
      this.msgBubble.btnNext.setVisible(false);
      this.msgBubble.btnClose.setVisible(false);
      this.msgBubble.btnOpt1.setVisible(false);
      this.msgBubble.btnOpt2.setVisible(false);
    }
  }

  // [UPDATED] - Handles chaining
  startInteraction(interactableOrData) {
    // 1. Determine if we are getting raw data or a map object
    let data = interactableOrData.interaction ? interactableOrData.interaction : interactableOrData;
    
    console.log("%c[Interaction Start]", "color: orange", data);

    // 2. CHECK: Is the player already busy?
    if (this.isInteracting) {
        console.warn("Blocked! Player is already interacting.");
        return; 
    }
    
    if (!data) {
        console.error("No data found for interaction");
        return;
    }

    // 3. Set State
    this.isInteracting = true;
    this.currentInteractionData = data; // Important: Save this for the chain check later!
    this.dialogueIndex = 0;
    
    this.setBubbleVisible(true);

    // 4. Route to correct type
    if (data.type === "dialogue") {
      console.log("Type: Dialogue");
      this.currentLines = data.lines;
      this.showLine(0);
    } else if (data.type === "choice") {
      console.log("Type: Choice");
      this.showChoice(data);
    }
  }

  showLine(index) {
    this.msgBubble.text.setText(this.currentLines[index]);
    
    // Check if this is the last line of the current array
    const isLastLine = index === this.currentLines.length - 1;
    
    // Check if a chain exists after this array
    const hasChain = this.currentInteractionData && this.currentInteractionData.chain;

    this.toggleButtons(true);
    this.msgBubble.btnOpt1.setVisible(false);
    this.msgBubble.btnOpt2.setVisible(false);

    // LOGIC: Show NEXT if it's NOT the last line, OR if there is a chain waiting
    this.msgBubble.btnNext.setVisible(!isLastLine || hasChain);
    
    // LOGIC: Show CLOSE only if it IS the last line AND there is NO chain
    this.msgBubble.btnClose.setVisible(isLastLine && !hasChain);
  }

  showChoice(data) {
    this.msgBubble.text.setText(data.prompt);
    this.currentOptions = data.options;
    this.toggleButtons(true);
    this.msgBubble.btnNext.setVisible(false);
    this.msgBubble.btnClose.setVisible(false);
    this.msgBubble.btnOpt1.setVisible(true);
    this.msgBubble.btnOpt1.setText(data.options[0].text);
    this.msgBubble.btnOpt2.setVisible(true);
    this.msgBubble.btnOpt2.setText(data.options[1].text);
  }

  handleChoice(optionData) {
    if (optionData.scene) {
      if (optionData.scene === 'OutsideScene') {
          this.scene.start('OutsideScene', optionData.data);
      } else {
          this.scene.start(optionData.scene);
      }
      return;
    }
    if (optionData.next) {
      // [UPDATED] Create a dummy interaction object so we don't loop the previous chain
      this.currentInteractionData = { type: "dialogue", lines: optionData.next };
      this.currentLines = optionData.next;
      this.dialogueIndex = 0;
      this.showLine(0);
    } else {
      this.endInteraction();
    }
  }

  // [UPDATED] - Checks for chain
  advanceDialogue() {
    this.dialogueIndex++;
    console.log(`Advancing Dialogue: ${this.dialogueIndex} / ${this.currentLines.length}`);

    if (this.dialogueIndex < this.currentLines.length) {
      // Show next line
      this.showLine(this.dialogueIndex);
    } else {
      // End of lines reached
      console.log("End of current lines. Checking for chain...");
      
      if (this.currentInteractionData && this.currentInteractionData.chain) {
          console.log("%c[Chain Found]", "color: green", "Triggering next step...");
          
          // ============================================================
          // !!! THE FIX !!!
          // We must manually flag 'isInteracting' as false right now.
          // Otherwise, startInteraction() will reject the new request.
          // ============================================================
          this.isInteracting = false; 
          
          this.startInteraction(this.currentInteractionData.chain);
      } else {
          console.log("No chain. Ending interaction.");
          this.endInteraction();
      }
    }
  }

  endInteraction() {
    this.isInteracting = false;
    this.setBubbleVisible(false);
    this.currentInteractionData = null;
    if (this.joystickThumb) {
      this.joystickThumb.x = this.joystickBase.x;
      this.joystickThumb.y = this.joystickBase.y;
    }
  }

  toggleButtons(visible) {
    this.msgBubble.btnNext.setVisible(visible);
    this.msgBubble.btnClose.setVisible(visible);
    this.msgBubble.btnOpt1.setVisible(visible);
    this.msgBubble.btnOpt2.setVisible(visible);
  }
}

const config = {
  type: Phaser.AUTO,
  width: BASE_WIDTH,
  height: BASE_HEIGHT,
  antialias: false,
  pixelArt: true,
  roundPixels: true,
  resolution: 1,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    zoom: 2
  },
  backgroundColor: '#87CEEB',
  physics: {
    default: 'arcade',
    arcade: { debug: false }
  },
  scene: [OutsideScene, InsideScene]
};

const game = new Phaser.Game(config);