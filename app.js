/**
 * Modern CV / Portfolio with Interactive Three.js 3D Open-Book Background
 * Himanshu Singh - Full Stack Developer
 */

// ============================================================================
// 1. WebGL & Feature Detection + Canvas Polyfills
// ============================================================================
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r = 0) {
        if (typeof r === 'number') r = [r, r, r, r];
        const [tl, tr, br, bl] = r;
        this.beginPath();
        this.moveTo(x + tl, y);
        this.lineTo(x + w - tr, y);
        this.quadraticCurveTo(x + w, y, x + w, y + tr);
        this.lineTo(x + w, y + h - br);
        this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
        this.lineTo(x + bl, y + h);
        this.quadraticCurveTo(x, y + h, x, y + h - bl);
        this.lineTo(x, y + tl);
        this.quadraticCurveTo(x, y, x + tl, y);
        this.closePath();
        return this;
    };
}

const WebGLSupport = {
    isAvailable() {
        try {
            const canvas = document.createElement('canvas');
            return !!(window.WebGLRenderingContext && 
                (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
        } catch (e) {
            return false;
        }
    }
};

// ============================================================================
// 2. Offscreen Reflection & Texture Manager
// ============================================================================
class ReflectionTextureManager {
    constructor() {
        this.width = 1024;
        this.height = 1448; // Classic A4/Folio proportion (~1:1.414)
        
        // Left & Right Page Canvases
        this.leftCanvas = document.createElement('canvas');
        this.leftCanvas.width = this.width;
        this.leftCanvas.height = this.height;
        this.leftCtx = this.leftCanvas.getContext('2d');

        this.rightCanvas = document.createElement('canvas');
        this.rightCanvas.width = this.width;
        this.rightCanvas.height = this.height;
        this.rightCtx = this.rightCanvas.getContext('2d');

        // Create Three.js Textures
        this.leftTexture = new THREE.CanvasTexture(this.leftCanvas);
        this.rightTexture = new THREE.CanvasTexture(this.rightCanvas);

        this.leftTexture.minFilter = THREE.LinearFilter;
        this.leftTexture.magFilter = THREE.LinearFilter;
        this.rightTexture.minFilter = THREE.LinearFilter;
        this.rightTexture.magFilter = THREE.LinearFilter;

        // Profile photo image object for canvas projection
        this.profileImg = new Image();
        this.profileImg.crossOrigin = 'anonymous';
        this.profileImgLoaded = false;
        this.profileImg.onload = () => {
            this.profileImgLoaded = true;
            this.update(this.currentSectionIndex, this.currentSectionProgress, true);
        };
        this.profileImg.src = 'photo.png';

        this.currentSectionIndex = 0;
        this.currentSectionProgress = 0;

        // Initial render
        this.renderLeftPage(0);
        this.renderRightPage(0);
        this.leftTexture.needsUpdate = true;
        this.rightTexture.needsUpdate = true;
    }

    // Apply paper atmosphere: dark parchment vignette, marginal lines, folio header
    applyPaperBase(ctx, pageNum, folioTitle, isLeft = false) {
        const w = this.width;
        const h = this.height;

        // Dark rich paper gradient
        const bgGrad = ctx.createLinearGradient(0, 0, w, h);
        bgGrad.addColorStop(0, '#15151c');
        bgGrad.addColorStop(0.5, '#121217');
        bgGrad.addColorStop(1, '#0e0e13');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Spine shadow / Inner gutter gradient
        const gutterGrad = ctx.createLinearGradient(isLeft ? w : 0, 0, isLeft ? w - 160 : 160, 0);
        gutterGrad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
        gutterGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gutterGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle outer edge vignette
        const edgeGrad = ctx.createLinearGradient(isLeft ? 0 : w, 0, isLeft ? 100 : w - 100, 0);
        edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
        edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, w, h);

        // Delicate ornamental borders
        ctx.strokeStyle = 'rgba(108, 99, 255, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(60, 60, w - 120, h - 120);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        ctx.strokeRect(70, 70, w - 140, h - 140);

        // Folio Header
        ctx.font = '600 20px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(139, 131, 255, 0.75)';
        ctx.textAlign = isLeft ? 'left' : 'right';
        ctx.fillText(folioTitle.toUpperCase(), isLeft ? 90 : w - 90, 105);

        // Page Number & watermark
        ctx.font = '500 18px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.textAlign = isLeft ? 'right' : 'left';
        ctx.fillText(`FOLIO ${pageNum}`, isLeft ? w - 90 : 90, 105);

        // Footer subtle watermark
        ctx.textAlign = 'center';
        ctx.font = '500 16px "Inter", sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillText('HIMANSHU SINGH · CURRICULUM VITAE', w / 2, h - 90);
    }

    renderLeftPage(sectionIndex) {
        const ctx = this.leftCtx;
        const w = this.width;
        
        switch (sectionIndex) {
            case 0: // Hero Left: Profile Presentation
                this.applyPaperBase(ctx, 'I', 'Prologue · Identity', true);
                
                // Profile Photo Frame
                if (this.profileImgLoaded) {
                    ctx.save();
                    const imgW = 330;
                    const imgH = 382;
                    const imgX = (w - imgW) / 2;
                    const imgY = 220;

                    // Studio backlight aura behind cutout
                    const glowGrad = ctx.createRadialGradient(w / 2, imgY + imgH * 0.6, 20, w / 2, imgY + imgH * 0.6, imgW * 0.85);
                    glowGrad.addColorStop(0, 'rgba(108, 99, 255, 0.45)');
                    glowGrad.addColorStop(0.6, 'rgba(59, 130, 246, 0.15)');
                    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = glowGrad;
                    ctx.beginPath();
                    ctx.arc(w / 2, imgY + imgH * 0.6, imgW * 0.85, 0, Math.PI * 2);
                    ctx.fill();

                    // Draw transparent cutout image
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
                    ctx.shadowBlur = 25;
                    ctx.drawImage(this.profileImg, imgX, imgY, imgW, imgH);
                    ctx.restore();
                }

                // Title badge
                ctx.textAlign = 'center';
                ctx.font = '700 32px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('HIMANSHU SINGH', w / 2, 720);

                ctx.font = '600 22px "JetBrains Mono", monospace';
                ctx.fillStyle = '#8b83ff';
                ctx.fillText('FULL STACK DEVELOPER', w / 2, 765);

                ctx.font = '400 18px "Inter", sans-serif';
                ctx.fillStyle = '#a0a0b0';
                ctx.fillText('Lovely Professional University · Class of 2030', w / 2, 805);

                // Quick Specs Box
                ctx.fillStyle = 'rgba(108, 99, 255, 0.08)';
                ctx.strokeStyle = 'rgba(108, 99, 255, 0.25)';
                ctx.beginPath();
                ctx.roundRect(120, 860, w - 240, 260, 16);
                ctx.fill();
                ctx.stroke();

                const specs = [
                    ['SPECIALIZATION', 'Full Stack & Voice AI Assistant Engineering'],
                    ['PRIMARY STACK', 'Python · Flask · JavaScript · C++ · SQL'],
                    ['LOCATION', 'Phagwara, Punjab, India'],
                    ['STATUS', 'Open for Internships & Collaborations']
                ];

                specs.forEach(([label, val], idx) => {
                    const y = 910 + idx * 52;
                    ctx.textAlign = 'left';
                    ctx.font = '700 14px "JetBrains Mono", monospace';
                    ctx.fillStyle = 'rgba(139, 131, 255, 0.85)';
                    ctx.fillText(label, 150, y);

                    ctx.font = '500 17px "Inter", sans-serif';
                    ctx.fillStyle = '#e8e8ed';
                    ctx.fillText(val, 150, y + 22);
                });
                break;

            case 1: // About Left: Biography & Ethos
                this.applyPaperBase(ctx, 'III', 'Profile · Narrative', true);

                ctx.textAlign = 'left';
                ctx.font = '800 38px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Who I Am', 110, 200);

                ctx.font = '400 20px "Inter", sans-serif';
                ctx.fillStyle = '#c5c5d2';
                const bioLines = [
                    'I am an ambitious Full Stack Developer and Computer Science',
                    'undergraduate at Lovely Professional University (2026–2030).',
                    '',
                    'Driven by an intense curiosity for building intelligent, high-impact',
                    'digital products, my work bridges responsive full-stack architecture',
                    'with machine learning, voice AI, and distributed systems.',
                    '',
                    'Whether architecting peer-to-peer gig marketplaces in 36-hour hackathons',
                    'or engineering voice automation agents, I focus on clean code,',
                    'robust design patterns, and frictionless user experiences.'
                ];
                bioLines.forEach((line, i) => {
                    ctx.fillText(line, 110, 260 + i * 36);
                });

                // Personal philosophy quote
                ctx.fillStyle = 'rgba(108, 99, 255, 0.08)';
                ctx.beginPath();
                ctx.roundRect(110, 700, w - 220, 190, 16);
                ctx.fill();

                ctx.font = 'italic 500 20px "Inter", sans-serif';
                ctx.fillStyle = '#8b83ff';
                ctx.fillText('"Code is the clay of our era; with it, we shape the', 140, 760);
                ctx.fillText(' invisible into intuitive reality."', 140, 796);
                ctx.font = '600 16px "JetBrains Mono", monospace';
                ctx.fillStyle = '#a0a0b0';
                ctx.fillText('— Himanshu Singh', 140, 845);
                break;

            case 2: // Skills Left: Core Languages
                this.applyPaperBase(ctx, 'V', 'Tech Stack · Languages', true);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Programming & Core', 110, 200);

                const coreSkills = [
                    { name: 'Python', desc: 'Flask, REST APIs, Automation, Scripting, AI/ML', level: 92 },
                    { name: 'JavaScript', desc: 'Modern ES6+, DOM manipulation, Web APIs, Node', level: 88 },
                    { name: 'C++', desc: 'Data Structures, Algorithms, Systems Programming', level: 85 },
                    { name: 'SQL', desc: 'Relational DBs, SQLite, Turso, Query Optimization', level: 86 }
                ];

                coreSkills.forEach((skill, i) => {
                    const y = 280 + i * 160;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
                    ctx.strokeStyle = 'rgba(108, 99, 255, 0.2)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 125, 14);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '700 24px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(skill.name, 140, y + 42);

                    ctx.font = '400 16px "Inter", sans-serif';
                    ctx.fillStyle = '#9b9ba8';
                    ctx.fillText(skill.desc, 140, y + 74);

                    // Progress Bar
                    const barW = w - 300;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                    ctx.fillRect(140, y + 94, barW, 8);
                    ctx.fillStyle = '#6c63ff';
                    ctx.fillRect(140, y + 94, barW * (skill.level / 100), 8);
                });
                break;

            case 3: // Projects Left: Featured Hackathon Works
                this.applyPaperBase(ctx, 'VII', 'Projects · Voice & AI', true);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('AI & Voice Innovations', 110, 200);

                const voiceProjects = [
                    {
                        title: 'Alexa Plus (Amazon Hackathon)',
                        tags: 'Python · Voice AI · Natural Language',
                        desc: 'AI-powered voice assistant engineered for conversational voice interactions with context retention and customized skill triggers.'
                    },
                    {
                        title: 'Witness Voice Assistant',
                        tags: 'Python · Flask · Audio Server',
                        desc: 'Dedicated voice recognition server handling backend command parsing, speech synthesis, and distributed execution.'
                    }
                ];

                voiceProjects.forEach((proj, idx) => {
                    const y = 270 + idx * 300;
                    ctx.fillStyle = 'rgba(108, 99, 255, 0.06)';
                    ctx.strokeStyle = 'rgba(139, 131, 255, 0.3)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 250, 16);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '700 24px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(proj.title, 140, y + 50);

                    ctx.font = '600 15px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#8b83ff';
                    ctx.fillText(proj.tags, 140, y + 85);

                    ctx.font = '400 17px "Inter", sans-serif';
                    ctx.fillStyle = '#a0a0b0';
                    ctx.fillText(proj.desc.slice(0, 55), 140, y + 130);
                    ctx.fillText(proj.desc.slice(55, 115), 140, y + 160);
                    ctx.fillText(proj.desc.slice(115), 140, y + 190);
                });
                break;

            default: // Education & Journey
                this.applyPaperBase(ctx, 'IX', 'Academics & Milestones', true);
                
                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Academic Foundation', 110, 200);

                ctx.fillStyle = 'rgba(108, 99, 255, 0.07)';
                ctx.strokeStyle = 'rgba(108, 99, 255, 0.3)';
                ctx.beginPath();
                ctx.roundRect(110, 270, w - 220, 280, 16);
                ctx.fill();
                ctx.stroke();

                ctx.font = '700 18px "JetBrains Mono", monospace';
                ctx.fillStyle = '#8b83ff';
                ctx.fillText('2026 — 2030 (UNDERGRADUATE)', 140, 325);

                ctx.font = '800 26px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Bachelor of Technology (B.Tech)', 140, 370);

                ctx.font = '500 20px "Inter", sans-serif';
                ctx.fillStyle = '#c5c5d2';
                ctx.fillText('Lovely Professional University (LPU)', 140, 410);

                ctx.font = '400 16px "Inter", sans-serif';
                ctx.fillStyle = '#9b9ba8';
                ctx.fillText('Focus: Computer Science, Data Structures, Full Stack Systems', 140, 455);
                ctx.fillText('Location: Phagwara, Punjab, India', 140, 490);
                break;
        }
    }

    renderRightPage(sectionIndex) {
        const ctx = this.rightCtx;
        const w = this.width;

        switch (sectionIndex) {
            case 0: // Hero Right: Key Accomplishments
                this.applyPaperBase(ctx, 'II', 'Executive Summary', false);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('At A Glance', 110, 200);

                // 3 Big stat cards
                const stats = [
                    { num: '6+', label: 'Shipped GitHub Projects', sub: 'Full stack, Voice AI & Web' },
                    { num: '3+', label: 'Hackathons Participated', sub: 'DevStorm, Amazon, Code2Career' },
                    { num: '100%', label: 'Driven & Passionate', sub: 'Constant learner & problem solver' }
                ];

                stats.forEach((s, i) => {
                    const y = 270 + i * 190;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
                    ctx.strokeStyle = 'rgba(108, 99, 255, 0.2)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 155, 16);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '800 46px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#8b83ff';
                    ctx.fillText(s.num, 140, y + 60);

                    ctx.font = '700 20px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(s.label, 140, y + 98);

                    ctx.font = '400 15px "Inter", sans-serif';
                    ctx.fillStyle = '#8b8b99';
                    ctx.fillText(s.sub, 140, y + 128);
                });

                // GitHub preview tag
                ctx.fillStyle = 'rgba(108, 99, 255, 0.1)';
                ctx.strokeStyle = 'rgba(108, 99, 255, 0.35)';
                ctx.beginPath();
                ctx.roundRect(110, 870, w - 220, 120, 14);
                ctx.fill();
                ctx.stroke();

                ctx.font = '600 16px "JetBrains Mono", monospace';
                ctx.fillStyle = '#8b83ff';
                ctx.fillText('GITHUB REPOSITORIES', 140, 915);
                ctx.font = '500 20px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('github.com/himanshusingh3107', 140, 952);
                break;

            case 1: // About Right: Contact Channels
                this.applyPaperBase(ctx, 'IV', 'Communication Channels', false);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Direct Coordinates', 110, 200);

                const channels = [
                    ['EMAIL', 'vs6231588@gmail.com', 'Primary communication for inquiries'],
                    ['PHONE', '+91 9161180547', 'Available during business hours'],
                    ['LINKEDIN', 'in/himanshusingh3107', 'Professional network & connections'],
                    ['GITHUB', 'himanshusingh3107', 'Open-source code & active contributions']
                ];

                channels.forEach(([title, val, note], i) => {
                    const y = 280 + i * 165;
                    ctx.fillStyle = 'rgba(108, 99, 255, 0.05)';
                    ctx.strokeStyle = 'rgba(108, 99, 255, 0.2)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 130, 14);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '700 14px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#8b83ff';
                    ctx.fillText(title, 140, y + 38);

                    ctx.font = '600 20px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(val, 140, y + 74);

                    ctx.font = '400 14px "Inter", sans-serif';
                    ctx.fillStyle = '#7a7a88';
                    ctx.fillText(note, 140, y + 104);
                });
                break;

            case 2: // Skills Right: Frameworks & Ecosystem
                this.applyPaperBase(ctx, 'VI', 'Frameworks & Tools', false);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Web & Infrastructure', 110, 200);

                const tools = [
                    { name: 'Flask Ecosystem', desc: 'Jinja templating, SQLAlchemy, RESTful routing', level: 90 },
                    { name: 'HTML5 & CSS3', desc: 'Responsive grids, Flexbox, Keyframe animations', level: 95 },
                    { name: 'Git & Version Control', desc: 'Branching strategies, GitHub CI/CD, PR review', level: 88 },
                    { name: 'Team Communication', desc: 'Agile collaboration, leadership, presentation', level: 92 }
                ];

                tools.forEach((tool, i) => {
                    const y = 280 + i * 160;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
                    ctx.strokeStyle = 'rgba(108, 99, 255, 0.2)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 125, 14);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '700 24px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(tool.name, 140, y + 42);

                    ctx.font = '400 16px "Inter", sans-serif';
                    ctx.fillStyle = '#9b9ba8';
                    ctx.fillText(tool.desc, 140, y + 74);

                    const barW = w - 300;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                    ctx.fillRect(140, y + 94, barW, 8);
                    ctx.fillStyle = '#3b82f6';
                    ctx.fillRect(140, y + 94, barW * (tool.level / 100), 8);
                });
                break;

            case 3: // Projects Right: Web & Platforms
                this.applyPaperBase(ctx, 'VIII', 'Web & Marketplace Works', false);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Full Stack Applications', 110, 200);

                const webProjects = [
                    {
                        title: 'Learning Platform',
                        tags: 'Flask · Turso DB · Role Dashboards',
                        desc: 'Full-stack courseware platform featuring student/instructor portals, dynamic quizzes, and cloud DB.'
                    },
                    {
                        title: 'Skill Swap (Code2Career Hackathon)',
                        tags: 'Flask · SQLite · Marketplace',
                        desc: 'Peer-to-peer gig exchange connecting creators with clients, featuring service listings and transaction flow.'
                    },
                    {
                        title: 'Rent Ledger (DevStorm Hackathon)',
                        tags: 'Python · Lease Management',
                        desc: 'Tenancy and rental ledger web application streamlining payments and billing records.'
                    }
                ];

                webProjects.forEach((proj, idx) => {
                    const y = 260 + idx * 240;
                    ctx.fillStyle = 'rgba(108, 99, 255, 0.06)';
                    ctx.strokeStyle = 'rgba(139, 131, 255, 0.3)';
                    ctx.beginPath();
                    ctx.roundRect(110, y, w - 220, 205, 16);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '700 22px "Inter", sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(proj.title, 140, y + 44);

                    ctx.font = '600 15px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#3b82f6';
                    ctx.fillText(proj.tags, 140, y + 76);

                    ctx.font = '400 16px "Inter", sans-serif';
                    ctx.fillStyle = '#a0a0b0';
                    ctx.fillText(proj.desc.slice(0, 52), 140, y + 115);
                    ctx.fillText(proj.desc.slice(52), 140, y + 145);
                });
                break;

            default: // Contact & Closing
                this.applyPaperBase(ctx, 'X', 'Closing · Reach Out', false);

                ctx.textAlign = 'left';
                ctx.font = '800 36px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Let’s Build Together', 110, 200);

                ctx.font = '400 20px "Inter", sans-serif';
                ctx.fillStyle = '#c5c5d2';
                ctx.fillText('Have an exciting opportunity or ambitious project?', 110, 260);
                ctx.fillText('I am ready to collaborate and contribute.', 110, 296);

                // Message Box Simulation
                ctx.fillStyle = 'rgba(108, 99, 255, 0.08)';
                ctx.strokeStyle = 'rgba(108, 99, 255, 0.3)';
                ctx.beginPath();
                ctx.roundRect(110, 360, w - 220, 350, 16);
                ctx.fill();
                ctx.stroke();

                ctx.font = '600 18px "JetBrains Mono", monospace';
                ctx.fillStyle = '#8b83ff';
                ctx.fillText('// INITIATE CONTACT', 140, 415);

                ctx.font = '400 18px "Inter", sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText('Email: vs6231588@gmail.com', 140, 465);
                ctx.fillText('Phone: +91 9161180547', 140, 510);
                ctx.fillText('LinkedIn: in/himanshusingh3107', 140, 555);
                ctx.fillText('GitHub: himanshusingh3107', 140, 600);
                ctx.fillText('Location: LPU, Phagwara, Punjab', 140, 645);

                ctx.font = '600 16px "JetBrains Mono", monospace';
                ctx.fillStyle = '#4ade80';
                ctx.fillText('● SYSTEM STATUS: ONLINE & READY', 140, 685);
                break;
        }
    }

    update(sectionIndex, sectionProgress, force = false) {
        if (!force && sectionIndex === this.currentSectionIndex && 
            Math.abs(sectionProgress - this.currentSectionProgress) < 0.05) {
            return;
        }

        this.currentSectionIndex = sectionIndex;
        this.currentSectionProgress = sectionProgress;

        this.renderLeftPage(sectionIndex);
        this.renderRightPage(sectionIndex);

        this.leftTexture.needsUpdate = true;
        this.rightTexture.needsUpdate = true;
    }

    dispose() {
        this.leftTexture.dispose();
        this.rightTexture.dispose();
    }
}

// ============================================================================
// 3. Three.js 3D Open-Book World Controller
// ============================================================================
class Book3DWorld {
    constructor(canvas, textureManager) {
        this.canvas = canvas;
        this.textureManager = textureManager;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
        this.camera.position.set(0, 0.6, 9.2);

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;

        // Lighting
        this.setupLights();

        // Book Group
        this.bookGroup = new THREE.Group();
        this.scene.add(this.bookGroup);

        // Build 3D Book Geometry & Layers
        this.buildBook();

        // Parallax & floating state
        this.mouseX = 0;
        this.mouseY = 0;
        this.targetMouseX = 0;
        this.targetMouseY = 0;
        this.clock = new THREE.Clock();

        this.bindEvents();
    }

    setupLights() {
        // Soft Ambient
        this.ambient = new THREE.AmbientLight(0xffffff, 0.85);
        this.scene.add(this.ambient);

        // Key light with subtle warm tint
        this.keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
        this.keyLight.position.set(4, 8, 6);
        this.scene.add(this.keyLight);

        // Atmospheric Purple Rim Light behind book
        this.purpleRim = new THREE.PointLight(0x7c3aed, 2.8, 16);
        this.purpleRim.position.set(0, -2, -2);
        this.scene.add(this.purpleRim);

        // Subtle Blue Fill Light from left
        this.blueFill = new THREE.DirectionalLight(0x2563eb, 0.65);
        this.blueFill.position.set(-6, 2, 4);
        this.scene.add(this.blueFill);

        // Dynamic Orbiting Cyan Point Light (sweeps rhythmic highlights across open pages)
        this.cyanOrbitLight = new THREE.PointLight(0x06b6d4, 2.2, 12);
        this.cyanOrbitLight.position.set(0, 1, 3);
        this.scene.add(this.cyanOrbitLight);

        // Dynamic Interactive 3D Cursor Spotlight (light reflects where mouse moves)
        this.cursor3DLight = new THREE.PointLight(0x818cf8, 2.2, 10);
        this.cursor3DLight.position.set(0, 0, 4);
        this.scene.add(this.cursor3DLight);
    }

    buildBook() {
        // Dimensions
        const pageWidth = 3.2;
        const pageHeight = 4.4;
        const pageThickness = 0.14;
        const coverPadding = 0.08;

        this.pageWidth = pageWidth;
        this.pageHeight = pageHeight;

        // Base Cover Materials
        const coverMaterial = new THREE.MeshStandardMaterial({
            color: 0x14141a,
            roughness: 0.6,
            metalness: 0.1
        });

        const coverEdgeMaterial = new THREE.MeshStandardMaterial({
            color: 0x6c63ff,
            roughness: 0.4,
            metalness: 0.3,
            emissive: 0x241d4a,
            emissiveIntensity: 0.35
        });

        // 1. Curved Spine
        const spineGeo = new THREE.CylinderGeometry(0.35, 0.35, pageHeight + coverPadding * 2, 24, 1, false, -Math.PI / 2, Math.PI);
        const spineMesh = new THREE.Mesh(spineGeo, coverMaterial);
        spineMesh.position.set(0, 0, -pageThickness - 0.12);
        spineMesh.rotation.y = Math.PI / 2;
        this.bookGroup.add(spineMesh);

        // 2. Left Hardcover
        const leftCoverGeo = new THREE.BoxGeometry(pageWidth + coverPadding, pageHeight + coverPadding * 2, 0.06);
        const leftCoverMesh = new THREE.Mesh(leftCoverGeo, coverMaterial);
        leftCoverMesh.position.set(-(pageWidth + coverPadding) / 2, 0, -pageThickness - 0.04);
        this.bookGroup.add(leftCoverMesh);

        // 3. Right Hardcover
        const rightCoverGeo = new THREE.BoxGeometry(pageWidth + coverPadding, pageHeight + coverPadding * 2, 0.06);
        const rightCoverMesh = new THREE.Mesh(rightCoverGeo, coverMaterial);
        rightCoverMesh.position.set((pageWidth + coverPadding) / 2, 0, -pageThickness - 0.04);
        this.bookGroup.add(rightCoverMesh);

        // 4. Left & Right Static Page Blocks (Thickness layers)
        const blockGeo = new THREE.BoxGeometry(pageWidth, pageHeight, pageThickness);
        const blockEdgeMat = new THREE.MeshStandardMaterial({
            color: 0x1d1d26,
            roughness: 0.95,
            metalness: 0.0
        });

        // Left static page surface with Left Canvas Reflection
        const leftPageMat = new THREE.MeshStandardMaterial({
            map: this.textureManager.leftTexture,
            roughness: 0.82,
            metalness: 0.05,
            emissive: 0x1a1829,
            emissiveIntensity: 0.28
        });

        const leftBlockMesh = new THREE.Mesh(blockGeo, [
            blockEdgeMat, // right
            blockEdgeMat, // left
            blockEdgeMat, // top
            blockEdgeMat, // bottom
            leftPageMat,  // front
            blockEdgeMat  // back
        ]);
        leftBlockMesh.position.set(-pageWidth / 2 - 0.02, 0, -pageThickness / 2);
        this.bookGroup.add(leftBlockMesh);
        this.leftPageMaterial = leftPageMat;

        // Right static page surface with Right Canvas Reflection
        const rightPageMat = new THREE.MeshStandardMaterial({
            map: this.textureManager.rightTexture,
            roughness: 0.82,
            metalness: 0.05,
            emissive: 0x1a1829,
            emissiveIntensity: 0.28
        });

        const rightBlockMesh = new THREE.Mesh(blockGeo, [
            blockEdgeMat, // right
            blockEdgeMat, // left
            blockEdgeMat, // top
            blockEdgeMat, // bottom
            rightPageMat, // front
            blockEdgeMat  // back
        ]);
        rightBlockMesh.position.set(pageWidth / 2 + 0.02, 0, -pageThickness / 2);
        this.bookGroup.add(rightBlockMesh);
        this.rightPageMaterial = rightPageMat;

        // 5. Dynamic Turning Pages (Leaves)
        this.numTurningPages = 4;
        this.turningPages = [];

        for (let i = 0; i < this.numTurningPages; i++) {
            const turningPage = this.createTurningPage(pageWidth, pageHeight, i);
            this.bookGroup.add(turningPage.pivot);
            this.turningPages.push(turningPage);
        }

        // Initial book rotation for natural reading tilt
        this.bookGroup.rotation.x = THREE.MathUtils.degToRad(18);
        this.bookGroup.position.y = -0.15;
    }

    createTurningPage(w, h, index) {
        // High segment grid to allow organic curled paper deformation
        const segX = 32;
        const segY = 16;
        const geom = new THREE.PlaneGeometry(w, h, segX, segY);

        // Shift origin so (0,0) is at the spine edge
        geom.translate(w / 2, 0, 0);

        // Store original positions for curl deformation
        geom.userData = {
            origPositions: geom.attributes.position.clone()
        };

        // Create backGeom with flipped UVs so text is never mirrored when turned to the left
        const backGeom = geom.clone();
        const uvs = backGeom.attributes.uv;
        for (let i = 0; i < uvs.count; i++) {
            uvs.setX(i, 1.0 - uvs.getX(i));
        }
        uvs.needsUpdate = true;
        backGeom.userData = {
            origPositions: backGeom.attributes.position.clone()
        };

        // Front and back materials for the turning leaf
        const frontMat = new THREE.MeshStandardMaterial({
            map: this.textureManager.rightTexture,
            roughness: 0.8,
            metalness: 0.05,
            side: THREE.FrontSide,
            emissive: 0x121020,
            emissiveIntensity: 0.2
        });

        const backMat = new THREE.MeshStandardMaterial({
            map: this.textureManager.leftTexture,
            roughness: 0.8,
            metalness: 0.05,
            side: THREE.BackSide,
            emissive: 0x121020,
            emissiveIntensity: 0.2
        });

        // Group with front and back meshes
        const leafGroup = new THREE.Group();
        const frontMesh = new THREE.Mesh(geom, frontMat);
        const backMesh = new THREE.Mesh(backGeom, backMat);
        leafGroup.add(frontMesh);
        leafGroup.add(backMesh);

        // Pivot object aligned at spine center x = 0
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, 0.02 + index * 0.008);
        pivot.add(leafGroup);

        return {
            pivot,
            geom,
            backGeom,
            frontMat,
            backMat,
            angle: 0,
            targetAngle: 0
        };
    }

    updateTurningPages(scrollProgress) {
        // Divide scroll progress [0, 1] across the turning pages
        const count = this.numTurningPages;

        for (let i = 0; i < count; i++) {
            const page = this.turningPages[i];

            // Stagger page flips based on scroll intervals
            const startProgress = 0.08 + (i / count) * 0.82;
            const endProgress = startProgress + 0.22;

            let turnFraction = (scrollProgress - startProgress) / (endProgress - startProgress);
            turnFraction = THREE.MathUtils.clamp(turnFraction, 0, 1);

            // Smooth cubic ease for natural flip motion
            const smoothT = turnFraction * turnFraction * (3 - 2 * turnFraction);
            const targetAngle = -smoothT * Math.PI;

            // Smooth interpolation
            page.angle += (targetAngle - page.angle) * 0.15;
            page.pivot.rotation.y = page.angle;

            // Organic paper curl deformation along spine normal
            this.deformCurledPage(page.geom, Math.abs(page.angle));
            if (page.backGeom) {
                page.backGeom.attributes.position.copy(page.geom.attributes.position);
                page.backGeom.attributes.position.needsUpdate = true;
                page.backGeom.computeVertexNormals();
            }
        }
    }

    deformCurledPage(geom, currentAngle) {
        const positions = geom.attributes.position;
        const orig = geom.userData.origPositions;
        const count = positions.count;
        const w = this.pageWidth;

        // Curl reaches peak intensity when page is vertical (angle ~ PI/2)
        const curlMagnitude = Math.sin(currentAngle) * 0.55;

        for (let i = 0; i < count; i++) {
            const ox = orig.getX(i);
            const oy = orig.getY(i);
            const oz = orig.getZ(i);

            // Fraction from spine (0 at spine to 1 at outer edge)
            const u = ox / w;

            // Dynamic curve: outer edge lifts and curves forward
            const zBend = Math.sin(u * Math.PI) * curlMagnitude * (1.0 - 0.2 * Math.abs(oy / (this.pageHeight / 2)));
            const xBend = ox - (1.0 - Math.cos(u * Math.PI * 0.4)) * curlMagnitude * 0.2;

            positions.setXYZ(i, xBend, oy, oz + zBend);
        }

        positions.needsUpdate = true;
        geom.computeVertexNormals();
    }

    bindEvents() {
        window.addEventListener('resize', () => this.onResize());

        window.addEventListener('mousemove', (e) => {
            this.targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
            this.targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
        }, { passive: true });
    }

    onResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        // Adjust book distance on smaller screens so book stays visible and proportioned
        if (width < 768) {
            this.camera.position.z = 11.5;
            this.bookGroup.scale.set(0.72, 0.72, 0.72);
        } else if (width < 1024) {
            this.camera.position.z = 10.2;
            this.bookGroup.scale.set(0.85, 0.85, 0.85);
        } else {
            this.camera.position.z = 9.2;
            this.bookGroup.scale.set(1, 1, 1);
        }
    }

    render(scrollProgress) {
        const delta = this.clock.getDelta();
        const elapsed = this.clock.getElapsedTime();

        // Smooth mouse damping
        this.mouseX += (this.targetMouseX - this.mouseX) * 0.05;
        this.mouseY += (this.targetMouseY - this.mouseY) * 0.05;

        // Subtle idle breathing motion + parallax tilt
        const idleFloat = Math.sin(elapsed * 1.2) * 0.04;
        this.bookGroup.position.y = -0.15 + idleFloat;
        this.bookGroup.rotation.y = this.mouseX * 0.12 + Math.sin(elapsed * 0.8) * 0.02;
        this.bookGroup.rotation.x = THREE.MathUtils.degToRad(18) - this.mouseY * 0.1;

        // Animate 3D Dynamic Lights
        const t = elapsed;
        if (this.cyanOrbitLight) {
            this.cyanOrbitLight.position.x = Math.sin(t * 0.75) * 4.2;
            this.cyanOrbitLight.position.y = Math.cos(t * 0.55) * 2.2;
            this.cyanOrbitLight.position.z = 2.4 + Math.sin(t * 1.1) * 1.0;
            this.cyanOrbitLight.intensity = 1.8 + Math.sin(t * 1.5) * 0.6;
        }

        if (this.purpleRim) {
            this.purpleRim.position.x = Math.cos(t * 0.5) * 2.5;
            this.purpleRim.position.y = -2 + Math.sin(t * 0.7) * 1.2;
            this.purpleRim.intensity = 2.4 + Math.cos(t * 1.3) * 0.8;
        }

        if (this.cursor3DLight) {
            this.cursor3DLight.position.x = this.mouseX * 3.8;
            this.cursor3DLight.position.y = -this.mouseY * 2.8 + 0.5;
            this.cursor3DLight.position.z = 3.8 - Math.abs(this.mouseX) * 0.5;
        }

        // Synchronize page turning with scroll progress
        this.updateTurningPages(scrollProgress);

        this.renderer.render(this.scene, this.camera);
    }

    dispose() {
        window.removeEventListener('resize', this.onResize);
        this.renderer.dispose();
    }
}

// ============================================================================
// 4. Scroll & Synchronizer Controller
// ============================================================================
class ScrollSynchronizer {
    constructor(textureManager, book3D) {
        this.textureManager = textureManager;
        this.book3D = book3D;

        this.scrollProgress = 0;
        this.targetScrollProgress = 0;

        this.sections = Array.from(document.querySelectorAll('section.cv-section'));
        this.numSections = this.sections.length;

        this.bindEvents();
    }

    bindEvents() {
        window.addEventListener('scroll', () => {
            this.updateScrollTarget();
        }, { passive: true });

        // Initial trigger
        this.updateScrollTarget();
    }

    updateScrollTarget() {
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        const maxScroll = Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight
        );
        this.targetScrollProgress = THREE.MathUtils.clamp(scrollTop / maxScroll, 0, 1);
    }

    update() {
        // Smooth exponential damping for fluid animation
        this.scrollProgress += (this.targetScrollProgress - this.scrollProgress) * 0.085;

        // Determine current section index
        const scaled = this.scrollProgress * (this.numSections - 1);
        const sectionIndex = Math.min(Math.floor(scaled), this.numSections - 1);
        const sectionProgress = scaled - sectionIndex;

        // Update 3D Book
        if (this.book3D) {
            this.book3D.render(this.scrollProgress);
        }

        // Update Offscreen Texture Reflection
        if (this.textureManager) {
            this.textureManager.update(sectionIndex, sectionProgress);
        }
    }
}

// ============================================================================
// 5. UI Controller (Typing, Animations, Form, Navigation)
// ============================================================================
class UIController {
    constructor() {
        this.initTypingEffect();
        this.initScrollReveal();
        this.initNavScroll();
        this.initSmoothNavLinks();
        this.initInteractiveLighting();
    }

    initTypingEffect() {
        const roles = [
            'Full Stack Developer',
            'Python Specialist',
            'Voice AI Builder',
            'B.Tech @ LPU (2030)',
            'Creative Problem Solver'
        ];
        let roleIndex = 0;
        let charIndex = 0;
        let isDeleting = false;
        const typedEl = document.querySelector('.typed-role');

        if (!typedEl) return;

        const type = () => {
            const current = roles[roleIndex];
            if (isDeleting) {
                typedEl.textContent = current.substring(0, charIndex - 1);
                charIndex--;
            } else {
                typedEl.textContent = current.substring(0, charIndex + 1);
                charIndex++;
            }

            let delay = isDeleting ? 40 : 85;

            if (!isDeleting && charIndex === current.length) {
                delay = 2200;
                isDeleting = true;
            } else if (isDeleting && charIndex === 0) {
                isDeleting = false;
                roleIndex = (roleIndex + 1) % roles.length;
                delay = 400;
            }

            setTimeout(type, delay);
        };

        setTimeout(type, 1200);
    }

    initScrollReveal() {
        const reveals = document.querySelectorAll('.reveal');
        if (!reveals.length) return;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                }
            });
        }, {
            threshold: 0.12,
            rootMargin: '0px 0px -40px 0px'
        });

        reveals.forEach((el) => observer.observe(el));
    }

    initNavScroll() {
        const nav = document.querySelector('nav');
        if (!nav) return;

        window.addEventListener('scroll', () => {
            if (window.scrollY > 40) {
                nav.classList.add('scrolled');
            } else {
                nav.classList.remove('scrolled');
            }
        }, { passive: true });
    }

    initSmoothNavLinks() {
        const links = document.querySelectorAll('.nav-links a');
        links.forEach((link) => {
            link.addEventListener('click', (e) => {
                const targetId = link.getAttribute('href');
                if (targetId && targetId.startsWith('#')) {
                    e.preventDefault();
                    const targetEl = document.querySelector(targetId);
                    if (targetEl) {
                        targetEl.scrollIntoView({ behavior: 'smooth' });
                    }
                    const navLinks = document.getElementById('navLinks');
                    if (navLinks) navLinks.classList.remove('active');
                }
            });
        });
    }

    initInteractiveLighting() {
        let mouseX = window.innerWidth / 2;
        let mouseY = window.innerHeight * 0.3;
        let currentX = mouseX;
        let currentY = mouseY;

        // Smooth cursor spotlight tracking
        window.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
        }, { passive: true });

        const updateSpotlight = () => {
            currentX += (mouseX - currentX) * 0.12;
            currentY += (mouseY - currentY) * 0.12;

            document.documentElement.style.setProperty('--cursor-x', `${currentX}px`);
            document.documentElement.style.setProperty('--cursor-y', `${currentY}px`);

            requestAnimationFrame(updateSpotlight);
        };
        updateSpotlight();

        // Card Border Light Sheen
        const cards = document.querySelectorAll('.glass');
        cards.forEach((card) => {
            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                card.style.setProperty('--card-x', `${e.clientX - rect.left}px`);
                card.style.setProperty('--card-y', `${e.clientY - rect.top}px`);
            }, { passive: true });
        });
    }
}

// Global mobile menu toggle
function toggleMenu() {
    const nav = document.getElementById('navLinks');
    if (nav) nav.classList.toggle('active');
}

// Global 1-Click CV Download as Word (.doc) Handler
function downloadCVAsDoc(e) {
    if (e && e.preventDefault) e.preventDefault();

    // Visual button feedback
    const btn = (e && e.currentTarget) ? e.currentTarget : null;
    let originalHtml = '';
    if (btn) {
        originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check-circle"></i> CV Downloaded!';
        btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
        btn.style.borderColor = '#10b981';
    }

    const docContent = `
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
  <meta charset="utf-8">
  <title>Himanshu Singh - Curriculum Vitae</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page Section1 {
      size: 8.5in 11.0in;
      margin: 0.75in 0.75in 0.75in 0.75in;
      mso-header-margin: 0.5in;
      mso-footer-margin: 0.5in;
    }
    div.Section1 { page: Section1; }
    body {
      font-family: 'Calibri', 'Arial', sans-serif;
      color: #1f2937;
      line-height: 1.45;
      font-size: 11pt;
    }
    h1 {
      font-size: 22pt;
      font-weight: bold;
      color: #1e3a8a;
      margin: 0 0 2pt 0;
      text-transform: uppercase;
      letter-spacing: 0.5pt;
    }
    .title-sub {
      font-size: 12.5pt;
      font-weight: bold;
      color: #4f46e5;
      margin: 0 0 6pt 0;
    }
    .contact-bar {
      font-size: 9.5pt;
      color: #4b5563;
      border-bottom: 2pt solid #1e3a8a;
      padding-bottom: 6pt;
      margin-bottom: 12pt;
    }
    .contact-bar a {
      color: #2563eb;
      text-decoration: none;
    }
    h2 {
      font-size: 12pt;
      font-weight: bold;
      color: #1e3a8a;
      text-transform: uppercase;
      letter-spacing: 0.5pt;
      border-bottom: 1pt solid #cbd5e1;
      padding-bottom: 3pt;
      margin: 12pt 0 6pt 0;
    }
    p {
      margin: 0 0 5pt 0;
      font-size: 10.5pt;
      color: #374151;
    }
    .table-row {
      width: 100%;
      margin-bottom: 2pt;
    }
    .table-left {
      font-weight: bold;
      font-size: 11pt;
      color: #111827;
    }
    .table-right {
      text-align: right;
      font-size: 10pt;
      color: #4f46e5;
      font-weight: bold;
    }
    .sub-desc {
      font-size: 10pt;
      color: #6b7280;
      font-style: italic;
      margin-bottom: 4pt;
    }
    ul {
      margin: 2pt 0 6pt 16pt;
      padding: 0;
    }
    li {
      font-size: 10pt;
      color: #374151;
      margin-bottom: 2pt;
    }
    .skill-category {
      font-size: 10.5pt;
      margin-bottom: 4pt;
    }
    .skill-name {
      font-weight: bold;
      color: #1e3a8a;
    }
  </style>
</head>
<body>
  <div class="Section1">
    <h1>HIMANSHU SINGH</h1>
    <div class="title-sub">Full Stack Developer | Python Specialist</div>
    <div class="contact-bar">
      Location: Phagwara, Punjab, India &nbsp;|&nbsp;
      Email: <a href="mailto:vs6231588@gmail.com">vs6231588@gmail.com</a> &nbsp;|&nbsp;
      Phone: +91 9161180547<br>
      LinkedIn: <a href="https://www.linkedin.com/in/himanshusingh3107">linkedin.com/in/himanshusingh3107</a> &nbsp;|&nbsp;
      GitHub: <a href="https://github.com/himanshusingh3107">github.com/himanshusingh3107</a>
    </div>

    <h2>Professional Summary</h2>
    <p>
      Dynamic and detail-oriented Full Stack Developer and Computer Science undergraduate at Lovely Professional University (Class of 2030). Demonstrated track record in building full-stack web applications, voice AI assistants, and robust backend systems using Python (Flask), JavaScript, C++, and SQL. Experienced in hackathon-driven rapid development, peer-to-peer marketplace platforms, and modern responsive user interfaces.
    </p>

    <h2>Education</h2>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 4pt;">
      <tr>
        <td class="table-left">Lovely Professional University (LPU)</td>
        <td class="table-right">Expected Graduation: 2030</td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Bachelor of Technology (B.Tech) in Computer Science & Engineering &nbsp;·&nbsp; Phagwara, Punjab</td>
      </tr>
    </table>
    <p style="font-size: 10pt; color: #4b5563;">
      Relevant Coursework: Data Structures & Algorithms, Object-Oriented Programming (C++), Relational Database Management Systems (SQL), Web Technologies, Python Systems Programming.
    </p>

    <h2>Technical Skills</h2>
    <div class="skill-category"><span class="skill-name">Programming Languages:</span> Python, JavaScript (ES6+), C++, SQL, HTML5, CSS3</div>
    <div class="skill-category"><span class="skill-name">Frameworks & Technologies:</span> Flask, Jinja2, RESTful APIs, Node.js basics</div>
    <div class="skill-category"><span class="skill-name">Databases & Cloud:</span> SQLite, Turso DB, Relational DB Design & Query Optimization</div>
    <div class="skill-category"><span class="skill-name">Tools & Environment:</span> Git, GitHub, VS Code, Linux/Bash, Three.js 3D WebGL</div>
    <div class="skill-category"><span class="skill-name">Core Competencies:</span> Full-Stack Web Architecture, Voice AI Assistant Engineering, Team Collaboration, Agile Problem Solving</div>

    <h2>Featured Projects & Innovations</h2>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">1. Alexa Plus (Amazon Developer Hackathon)</td>
        <td class="table-right"><a href="https://alexa-plus-one.vercel.app">Live Demo</a> &nbsp;|&nbsp; <a href="https://github.com/himanshusingh3107/Alexa-plus">GitHub</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Python, Voice AI, Speech Recognition, Vercel &nbsp;·&nbsp; Deployed at: alexa-plus-one.vercel.app</td>
      </tr>
    </table>
    <ul>
      <li>Engineered an AI-powered voice assistant for the Amazon Developer Hackathon focused on seamless conversational speech interactions.</li>
      <li>Implemented natural language command parsing, customized skill triggers, and audio execution routines.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">2. Skill Swap (Code2Career AI Hackathon)</td>
        <td class="table-right"><a href="https://skill-swap-xyz-group.vercel.app">Live Demo</a> &nbsp;|&nbsp; <a href="https://github.com/himanshusingh3107/Skill-Swap">GitHub</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Python, Flask, SQLite, HTML5, CSS3 &nbsp;·&nbsp; Deployed at: skill-swap-xyz-group.vercel.app</td>
      </tr>
    </table>
    <ul>
      <li>Built a peer-to-peer gig exchange marketplace connecting young creators with clients for skill bartering and freelance gigs.</li>
      <li>Developed service listings, transaction tracking, database relational schema, and responsive UI.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">3. Kisan Vaani (Amritsar Agricultural AI Assistant)</td>
        <td class="table-right"><a href="https://kisan-vaani-nine.vercel.app">Live Demo</a> &nbsp;|&nbsp; <a href="https://github.com/himanshusingh3107/Kisan-Vaani">GitHub</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Python, Voice AI, Multilingual (Punjabi/Hindi), Vercel &nbsp;·&nbsp; Deployed at: kisan-vaani-nine.vercel.app</td>
      </tr>
    </table>
    <ul>
      <li>Engineered a voice-first agricultural information assistant supporting small farmers around Amritsar, Punjab.</li>
      <li>Integrated zero-hallucination grounded agricultural advisories and multilingual audio support.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">4. Learning Platform (Full-Stack Courseware Portal)</td>
        <td class="table-right"><a href="https://github.com/himanshusingh3107/learning-platfrom">GitHub Repo</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Python, Flask, Turso DB, HTML5, CSS3, JavaScript</td>
      </tr>
    </table>
    <ul>
      <li>Architected a scalable, full-stack learning platform featuring role-based dashboards for students and instructors.</li>
      <li>Integrated cloud-native Turso database for secure course data management, study materials, and interactive quizzes.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">5. Voice Assistant for Android</td>
        <td class="table-right"><a href="https://github.com/himanshusingh3107/Voice-assistant-for-android">GitHub Repo</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Android, Kotlin, Jetpack Compose, Python, Voice AI &nbsp;·&nbsp; Hybrid On-Device Architecture</td>
      </tr>
    </table>
    <ul>
      <li>Architected a native Android and Kotlin voice assistant utilizing signal-driven hybrid routing for on-device and cloud voice requests.</li>
      <li>Integrated on-device ML Kit / local tools for private queries and voice automation with intelligent campus assistance workflows.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">6. Witness Voice Assistant</td>
        <td class="table-right"><a href="https://github.com/himanshusingh3107/Witness-voice-assistant">GitHub Repo</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Python, Flask, Speech Synthesis, Audio Backend Server</td>
      </tr>
    </table>
    <ul>
      <li>Designed a client-server voice assistant architecture processing microphone commands via a dedicated Flask backend.</li>
      <li>Enabled automated script execution and text-to-speech audio feedback.</li>
    </ul>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 6pt;">
      <tr>
        <td class="table-left">6. Interactive 3D Portfolio & Resume</td>
        <td class="table-right"><a href="https://github.com/himanshusingh3107">GitHub Repo</a></td>
      </tr>
      <tr>
        <td colspan="2" class="sub-desc">Tech Stack: Three.js, WebGL, JavaScript (ES6+), HTML5, CSS3</td>
      </tr>
    </table>
    <ul>
      <li>Constructed an interactive portfolio featuring a real-time 3D open book background synchronized with vertical page scroll.</li>
      <li>Integrated offscreen canvas projection textures, organic paper curl physics, and 1-click DOC resume generation.</li>
    </ul>

    <h2>Hackathons & Extracurricular Highlights</h2>
    <ul>
      <li><strong>Amazon Developer Hackathon:</strong> Built voice AI application (Alexa Plus).</li>
      <li><strong>DevStorm Hackathon (LPU):</strong> Developed rent management solution (Rent Ledger).</li>
      <li><strong>Code2Career AI Hackathon:</strong> Built peer-to-peer marketplace (Skill Swap).</li>
      <li><strong>Open Source & Community:</strong> Maintainer of 6+ public repositories on GitHub.</li>
    </ul>
  </div>
</body>
</html>
    `;

    try {
        const blob = new Blob(['\ufeff', docContent], {
            type: 'application/msword;charset=utf-8'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Himanshu_Singh_CV.doc';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (err) {
        console.error('Failed to download CV as doc:', err);
    }

    if (btn) {
        setTimeout(() => {
            btn.innerHTML = originalHtml;
            btn.style.background = '';
            btn.style.borderColor = '';
            btn.disabled = false;
        }, 3000);
    }
}

// Global contact form submit handler
function handleSubmit(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    if (!btn) return;

    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-check-circle"></i> Message Sent Successfully!';
    btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';

    setTimeout(() => {
        btn.innerHTML = originalText;
        btn.style.background = '';
        e.target.reset();
    }, 3500);
}

// ============================================================================
// 6. Ambient Bioluminescent Particle Light Sparks
// ============================================================================
class LightingParticleManager {
    constructor(canvasId = 'lighting-particles-canvas') {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        if (!this.ctx) return;

        this.particles = [];
        this.numParticles = 38;
        this.running = true;

        this.resize();
        this.initParticles();
        this.bindEvents();
        this.animate();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    initParticles() {
        this.particles = [];
        const colors = [
            'rgba(168, 85, 247, ', // purple
            'rgba(56, 189, 248, ',  // cyan
            'rgba(129, 140, 248, ', // indigo
            'rgba(244, 114, 182, '  // pink/magenta
        ];

        for (let i = 0; i < this.numParticles; i++) {
            this.particles.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                radius: Math.random() * 2.2 + 0.8,
                glowRadius: Math.random() * 14 + 8,
                colorBase: colors[Math.floor(Math.random() * colors.length)],
                baseAlpha: Math.random() * 0.45 + 0.2,
                speedY: -(Math.random() * 0.45 + 0.18),
                speedX: (Math.random() - 0.5) * 0.25,
                wobbleSpeed: Math.random() * 0.02 + 0.01,
                wobblePhase: Math.random() * Math.PI * 2,
                pulseSpeed: Math.random() * 0.03 + 0.015,
                pulsePhase: Math.random() * Math.PI * 2
            });
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => {
            this.resize();
        });

        document.addEventListener('visibilitychange', () => {
            this.running = !document.hidden;
            if (this.running) this.animate();
        });
    }

    animate() {
        if (!this.running) return;

        this.ctx.clearRect(0, 0, this.width, this.height);

        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];

            // Update movement
            p.wobblePhase += p.wobbleSpeed;
            p.pulsePhase += p.pulseSpeed;

            p.y += p.speedY;
            p.x += p.speedX + Math.sin(p.wobblePhase) * 0.35;

            // Recycle if out of screen
            if (p.y < -30) {
                p.y = this.height + 20;
                p.x = Math.random() * this.width;
            }
            if (p.x < -30) p.x = this.width + 20;
            if (p.x > this.width + 30) p.x = -20;

            const alpha = Math.max(0.08, p.baseAlpha + Math.sin(p.pulsePhase) * 0.2);

            // Draw glowing particle
            const grad = this.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.glowRadius);
            grad.addColorStop(0, p.colorBase + alpha + ')');
            grad.addColorStop(0.3, p.colorBase + (alpha * 0.6) + ')');
            grad.addColorStop(1, p.colorBase + '0)');

            this.ctx.fillStyle = grad;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.glowRadius, 0, Math.PI * 2);
            this.ctx.fill();

            // Core bright point
            this.ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.radius * 0.7, 0, Math.PI * 2);
            this.ctx.fill();
        }

        requestAnimationFrame(() => this.animate());
    }

    dispose() {
        this.running = false;
    }
}

// ============================================================================
// 7. Application Bootstrap
// ============================================================================
window.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize UI Controls & Ambient Particle Lights
    new UIController();
    const particleManager = new LightingParticleManager();

    const canvas = document.getElementById('book-canvas');
    if (!canvas) return;

    // 2. Check WebGL Support
    if (!WebGLSupport.isAvailable() || typeof THREE === 'undefined') {
        console.warn('WebGL is not supported or Three.js is unavailable. Falling back gracefully.');
        canvas.style.display = 'none';
        return;
    }

    try {
        // 3. Initialize Texture Manager
        const textureManager = new ReflectionTextureManager();

        // 4. Initialize 3D Book World
        const book3D = new Book3DWorld(canvas, textureManager);
        book3D.onResize(); // Initial sizing

        // 5. Initialize Scroll & Synchronizer Controller
        const synchronizer = new ScrollSynchronizer(textureManager, book3D);

        // 6. Main Animation Loop
        let animationFrameId;
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);
            synchronizer.update();
        };
        animate();

        // 7. Clean up on page unload
        window.addEventListener('beforeunload', () => {
            cancelAnimationFrame(animationFrameId);
            if (particleManager) particleManager.dispose();
            book3D.dispose();
            textureManager.dispose();
        });

    } catch (err) {
        console.error('Failed to initialize 3D Book scene:', err);
        canvas.style.display = 'none';
    }
});
