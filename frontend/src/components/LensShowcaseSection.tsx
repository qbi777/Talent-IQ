import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Briefcase,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';

type CameraPresetKey = 'overview' | 'ingestion' | 'conduit' | 'intelligence';
type TechCategory = 'all' | 'data' | 'ml' | 'delivery';

interface CameraPreset {
  key: CameraPresetKey;
  code: string;
  label: string;
  summary: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    key: 'overview',
    code: '00',
    label: 'Full Neural Pipeline',
    summary: 'End-to-end signal ingestion from raw binary test records through the multi-stage LENS conduit into student intelligence.',
    position: [0, 0.85, 13.4],
    target: [0, -0.05, 0],
  },
  {
    key: 'ingestion',
    code: '01',
    label: 'Binary Data Ingestion',
    summary: 'Data Base exam attempts, attendance, timing telemetry, and consolidated Pandas feature vectors enter the emerald matrix sphere.',
    position: [-5.1, 0.65, 7.6],
    target: [-5.6, 0, 0],
  },
  {
    key: 'conduit',
    code: '02',
    label: 'Optical ML Conduit',
    summary: 'Multi-chamber LSTM sequence modeling, XGBoost readiness scoring, and K-Means clustering transform raw data inside the LENS core.',
    position: [0, 0.9, 6.8],
    target: [0, 0, 0],
  },
  {
    key: 'intelligence',
    code: '03',
    label: 'Intelligence Output',
    summary: 'NLP skill matching and recommendation logic project forecasts, skill gaps, and career readiness onto each student profile.',
    position: [5.1, 0.65, 7.6],
    target: [5.6, 0, 0],
  },
];

interface TechRow {
  technology: string;
  layer: string;
  category: Exclude<TechCategory, 'all'>;
  functionText: string;
}

const TECHNOLOGIES_MATRIX: TechRow[] = [
  {
    technology: 'Data Base',
    layer: 'Source Storage',
    category: 'data',
    functionText: 'Stores exam results, attendance, student records, and historical performance',
  },
  {
    technology: 'Data Base script',
    layer: 'Automated ETL',
    category: 'data',
    functionText: 'Collects data from different Data Base records and automates pipeline updates',
  },
  {
    technology: 'Python',
    layer: 'Core Runtime',
    category: 'data',
    functionText: 'Main language for data processing and ML development',
  },
  {
    technology: 'Pandas',
    layer: 'Data Wrangling',
    category: 'data',
    functionText: 'Consolidates student test histories and prepares structured datasets',
  },
  {
    technology: 'NumPy',
    layer: 'Numerical Compute',
    category: 'data',
    functionText: 'Performs numerical calculations, statistical analysis, and feature preparation',
  },
  {
    technology: 'Scikit-learn',
    layer: 'Baseline ML',
    category: 'ml',
    functionText: 'Builds baseline models, classifies student readiness, and discovers student learning profiles',
  },
  {
    technology: 'XGBoost / LightGBM',
    layer: 'Gradient Boosting',
    category: 'ml',
    functionText: 'Predicts future scores, performance trends, and placement readiness from structured data',
  },
  {
    technology: 'TensorFlow / Keras (LSTM)',
    layer: 'Sequence Deep Learning',
    category: 'ml',
    functionText: 'Learns sequential patterns in past student performance and forecasts future learning outcomes',
  },
  {
    technology: 'Clustering (K-Means)',
    layer: 'Cohort Segmentation',
    category: 'ml',
    functionText: 'Groups students by performance patterns, strengths, learning consistency, and improvement needs',
  },
  {
    technology: 'Recommendation Engine',
    layer: 'Adaptive Guidance',
    category: 'delivery',
    functionText: 'Recommends practice topics, study plans, mock tests, and skill-building actions',
  },
  {
    technology: 'NLP / Sentence Transformers',
    layer: 'Semantic Matching',
    category: 'delivery',
    functionText: 'Extracts skills from job descriptions and matches them against student skill profiles',
  },
  {
    technology: 'FastAPI',
    layer: 'Inference Service',
    category: 'delivery',
    functionText: 'Connects trained ML models to Talent IQ dashboards and applications',
  },
  {
    technology: 'Google Drive',
    layer: 'Artifact Registry',
    category: 'data',
    functionText: 'Stores datasets, model versions, generated reports, and training artifacts',
  },
  {
    technology: 'Looker Studio / Web Dashboard',
    layer: 'Visual Intelligence',
    category: 'delivery',
    functionText: 'Displays student analytics, predictions, skill gaps, and career recommendations',
  },
];

interface CapabilityCard {
  code: string;
  title: string;
  subtitle: string;
  description: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  wide?: boolean;
}

const LENS_CAPABILITIES: CapabilityCard[] = [
  {
    code: '01',
    title: 'Historical Performance Analysis',
    subtitle: 'Longitudinal Record Synthesis',
    description:
      'Analyze previous exams, marks, topic-wise results, attendance, and improvement patterns across every completed assessment.',
    detail: 'Tracks accuracy velocity, per-question pacing, and topic retention over sequential terms.',
    icon: BarChart3,
    wide: true,
  },
  {
    code: '02',
    title: 'Future Performance Prediction',
    subtitle: 'LSTM & Gradient Boosted Forecasting',
    description:
      'Use LSTM and ML models to forecast future scores, topic mastery, and performance trends before high-stakes exams arrive.',
    detail: 'Combines sequential time-series modeling with structured exam features for early intervention.',
    icon: TrendingUp,
    wide: true,
  },
  {
    code: '03',
    title: 'Student Capability Profiling',
    subtitle: 'K-Means Behavioral Archetypes',
    description:
      'Identify strengths, weak areas, consistency, problem-solving ability, and skill development needs.',
    detail: 'Separates conceptual gaps from pacing or stress-induced errors.',
    icon: BrainCircuit,
  },
  {
    code: '04',
    title: 'Career & Company Matching',
    subtitle: 'NLP Job-Skill Alignment',
    description:
      'Compare the student’s current skills with company-specific hiring requirements and target job roles.',
    detail: 'Sentence Transformer embeddings measure semantic overlap against real role expectations.',
    icon: Briefcase,
  },
  {
    code: '05',
    title: 'Personalized Improvement Engine',
    subtitle: 'Targeted Action Plans',
    description:
      'Generate recommended learning actions, practice plans, aptitude preparation, coding exercises, and interview preparation.',
    detail: 'Produces week-by-week drills tailored to highest-leverage skill gaps.',
    icon: Compass,
  },
];

interface PipelineNode {
  id: string;
  step: string;
  title: string;
  engine: string;
  stage: 'Ingestion' | 'Profiling' | 'Prediction' | 'Matching' | 'Delivery';
  description: string;
  inputs: string[];
  outputs: string[];
}

const PIPELINE_NODES: PipelineNode[] = [
  {
    id: 'sheets',
    step: '01',
    title: 'Talent IQ Test Data Base',
    engine: 'Data Base',
    stage: 'Ingestion',
    description: 'Raw student submissions, marks, attendance logs, and per-question timing matrices stored in structured Data Base tables.',
    inputs: ['Exam Responses', 'Attendance Logs', 'Question Metadata'],
    outputs: ['Synchronized Data Base Tables'],
  },
  {
    id: 'apps-script',
    step: '02',
    title: 'Data Collection',
    engine: 'Data Base script',
    stage: 'Ingestion',
    description: 'Automates scheduled extraction across multiple Data Base assessment tables and triggers clean pipeline updates.',
    inputs: ['Multi-Table Data Base Feeds', 'Roster Keys'],
    outputs: ['Unified Raw Extracts'],
  },
  {
    id: 'consolidation',
    step: '03',
    title: 'Student Data Consolidation',
    engine: 'Python & Pandas',
    stage: 'Ingestion',
    description: 'Joins student identities across exams, normalizes scores, and builds longitudinal per-student histories.',
    inputs: ['Raw Extracts', 'Student Register IDs'],
    outputs: ['Clean Student Time-Series'],
  },
  {
    id: 'features',
    step: '04',
    title: 'Feature Engineering & Analytics',
    engine: 'NumPy & Scikit-learn',
    stage: 'Profiling',
    description: 'Computes rolling accuracy, consistency variance, topic mastery ratios, response pacing, and stress stability.',
    inputs: ['Clean Student Time-Series'],
    outputs: ['Engineered Feature Matrix'],
  },
  {
    id: 'profile',
    step: '05',
    title: 'Student Intelligence Profile',
    engine: 'Clustering (K-Means)',
    stage: 'Profiling',
    description: 'Clusters cohorts into interpretable learning profiles highlighting strengths, risk areas, and consistency.',
    inputs: ['Engineered Feature Matrix'],
    outputs: ['Student Capability & Cluster Profile'],
  },
  {
    id: 'ml-engine',
    step: '06',
    title: 'ML Prediction Engine',
    engine: 'TensorFlow LSTM + XGBoost',
    stage: 'Prediction',
    description: 'Branches student histories into sequence-aware neural forecasting and gradient-boosted readiness scoring.',
    inputs: ['Student Capability & Cluster Profile'],
    outputs: ['LSTM Forecast', 'XGBoost Readiness'],
  },
  {
    id: 'lstm',
    step: '06A',
    title: 'LSTM · Future Performance',
    engine: 'TensorFlow / Keras',
    stage: 'Prediction',
    description: 'Learns sequential momentum across prior exams to forecast trajectory direction and expected future outcomes.',
    inputs: ['Ordered Exam Sequences'],
    outputs: ['Performance Trend Forecast'],
  },
  {
    id: 'xgboost',
    step: '06B',
    title: 'XGBoost · Readiness & Score',
    engine: 'XGBoost / LightGBM',
    stage: 'Prediction',
    description: 'Predicts expected numeric score bands and placement readiness probability from structured tabular features.',
    inputs: ['Structured Feature Matrix'],
    outputs: ['Readiness Score & Band'],
  },
  {
    id: 'company-reqs',
    step: '07A',
    title: 'Company & Job Requirements',
    engine: 'NLP / Sentence Transformers',
    stage: 'Matching',
    description: 'Extracts required technical, aptitude, and domain competencies directly from target company role descriptions.',
    inputs: ['Target Role Descriptions'],
    outputs: ['Structured Competency Benchmarks'],
  },
  {
    id: 'skill-gap',
    step: '07',
    title: 'Skill Gap Analysis',
    engine: 'Semantic Vector Comparison',
    stage: 'Matching',
    description: 'Compares verified student proficiency and forecasted mastery against target role competency vectors.',
    inputs: ['LSTM & XGBoost Outputs', 'Competency Benchmarks'],
    outputs: ['Ranked Competency Gaps'],
  },
  {
    id: 'career-match',
    step: '08A',
    title: 'Career Matching Engine',
    engine: 'Skill-Matching Decision Logic',
    stage: 'Delivery',
    description: 'Evaluates fit across job families and target companies using dedicated skill-matching and decision logic.',
    inputs: ['Ranked Competency Gaps', 'Capability Profile'],
    outputs: ['Matched Roles & Fit Tiers'],
  },
  {
    id: 'recommender',
    step: '08B',
    title: 'Recommendation Engine',
    engine: 'Personalized Guidance Rules',
    stage: 'Delivery',
    description: 'Prioritizes practice topics, mock tests, aptitude drills, coding sets, and interview preparation actions.',
    inputs: ['Ranked Competency Gaps', 'Stress & Pacing Metrics'],
    outputs: ['Actionable Study Actions'],
  },
  {
    id: 'outputs',
    step: '09',
    title: 'Dashboard & Improvement Plan',
    engine: 'FastAPI · LENS Web Dashboard',
    stage: 'Delivery',
    description: 'Delivers visual forecasts, skill gaps, career matches, and individualized roadmaps to students and faculty.',
    inputs: ['Matched Roles & Fit Tiers', 'Actionable Study Actions'],
    outputs: ['Talent IQ LENS Dashboard', 'Student Improvement Plan'],
  },
];

const FINAL_STUDENT_OUTPUTS = [
  {
    num: '01',
    title: 'Historical Performance Summary',
    description: 'Consolidated exam scores, attendance record, topic-wise mastery breakdown, and longitudinal trend trajectory.',
  },
  {
    num: '02',
    title: 'LSTM Performance Trend Forecast',
    description: 'Sequence-learned projection of upcoming exam score trajectory and momentum across future assessment cycles.',
  },
  {
    num: '03',
    title: 'Placement & Exam Readiness Score',
    description: 'XGBoost and LightGBM classification quantifying readiness tier and expected score range on benchmark evaluations.',
  },
  {
    num: '04',
    title: 'Capability & Learning Cluster Profile',
    description: 'K-Means cohort grouping identifying core conceptual strengths, weak topics, and cross-session consistency.',
  },
  {
    num: '05',
    title: 'Speed, Accuracy & Cognitive Stability',
    description: 'Diagnostic breakdown of question-by-question time efficiency, accuracy retention, and pressure handling patterns.',
  },
  {
    num: '06',
    title: 'Career Role & Company Fit Index',
    description: 'NLP Sentence Transformer alignment scores ranking suitability against real company hiring benchmarks.',
  },
  {
    num: '07',
    title: 'Prioritized Skill-Gap Matrix',
    description: 'Clear side-by-side comparison showing verified skills versus missing competencies required for target roles.',
  },
  {
    num: '08',
    title: 'Personalized Study & Mock Plan',
    description: 'Targeted practice topics, mock tests, aptitude drills, and coding exercises ordered by score uplift impact.',
  },
  {
    num: '09',
    title: 'Interview Preparation Roadmap',
    description: 'Role-aligned technical and behavioral preparation checklist delivered through FastAPI to the LENS Dashboard.',
  },
];

// ---------------------------------------------------------------------------
// Procedural CanvasTexture Builders (Zero External Asset Requests / Zero 404s)
// ---------------------------------------------------------------------------

function createBinarySphereTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#03170d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle latitude & meridian telemetry lines
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.18)';
    ctx.lineWidth = 1;
    for (let y = 16; y < canvas.height; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    for (let x = 0; x < canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    // Crisp glowing binary digits along bands
    ctx.font = 'bold 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let row = 0; row < 22; row++) {
      const y = 18 + row * 22;
      const latFactor = Math.sin((row / 21) * Math.PI);
      for (let col = 0; col < 76; col++) {
        const x = 8 + col * 13.4;
        const r = nextRand();
        const bit = r > 0.48 ? '1' : '0';
        if (r > 0.965) {
          // Bright amber/gold telemetry node block
          ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
          ctx.fillRect(x - 1, y - 6, 11, 12);
          ctx.fillStyle = '#052e16';
          ctx.fillText(bit, x + 1, y);
        } else if (r > 0.92) {
          // Bright emerald data cell
          ctx.fillStyle = 'rgba(74, 222, 128, 0.9)';
          ctx.fillRect(x - 1, y - 5, 10, 11);
          ctx.fillStyle = '#022c22';
          ctx.fillText(bit, x + 1, y);
        } else {
          const alpha = (0.35 + nextRand() * 0.6) * (0.45 + 0.55 * latFactor);
          ctx.fillStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
          ctx.fillText(bit, x, y);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createIntelligenceHudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Pearlescent luminous radial gradient backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bgGrad.addColorStop(0, '#eef2f6');
    bgGrad.addColorStop(0.5, '#ffffff');
    bgGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle geometric grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    const drawTile = (
      x: number,
      y: number,
      w: number,
      h: number,
      drawContent: (cx: CanvasRenderingContext2D) => void
    ) => {
      ctx.save();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();
      drawContent(ctx);
      ctx.restore();
    };

    // Place HUD tiles cleanly around equatorial band (visible from front camera)
    const offsets = [60, 520];
    offsets.forEach((ox) => {
      // Tile 1: Vertical Bar Chart (Historical & Forecasted Scores)
      drawTile(ox + 28, 118, 152, 108, (c) => {
        c.fillStyle = 'rgba(100, 116, 139, 0.45)';
        const bars = [32, 48, 42, 64, 78];
        bars.forEach((bh, i) => {
          c.fillStyle = i === 4 ? 'rgba(51, 65, 85, 0.72)' : 'rgba(100, 116, 139, 0.42)';
          c.fillRect(ox + 48 + i * 24, 206 - bh, 15, bh);
        });
      });

      // Tile 2: Donut Readiness Gauge
      drawTile(ox + 28, 240, 152, 108, (c) => {
        const cx = ox + 104;
        const cy = 294;
        c.lineWidth = 14;
        c.strokeStyle = 'rgba(203, 213, 225, 0.65)';
        c.beginPath();
        c.arc(cx, cy, 32, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = 'rgba(71, 85, 105, 0.72)';
        c.beginPath();
        c.arc(cx, cy, 32, -Math.PI / 2, Math.PI * 0.95);
        c.stroke();
      });

      // Tile 3: Smooth LSTM Trajectory Sparkline
      drawTile(ox + 196, 118, 168, 108, (c) => {
        c.strokeStyle = 'rgba(71, 85, 105, 0.75)';
        c.lineWidth = 3;
        c.beginPath();
        const pts = [
          [ox + 214, 198],
          [ox + 244, 182],
          [ox + 276, 188],
          [ox + 308, 156],
          [ox + 344, 136],
        ];
        pts.forEach(([px, py], i) => {
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        });
        c.stroke();
        c.fillStyle = 'rgba(51, 65, 85, 0.85)';
        pts.forEach(([px, py]) => {
          c.beginPath();
          c.arc(px, py, 4, 0, Math.PI * 2);
          c.fill();
        });
      });

      // Tile 4: Student Silhouette & Profile Match Bars
      drawTile(ox + 196, 240, 168, 108, (c) => {
        const ax = ox + 240;
        const ay = 282;
        c.fillStyle = 'rgba(100, 116, 139, 0.52)';
        c.beginPath();
        c.arc(ax, ay, 14, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(ax, ay + 34, 22, Math.PI, 0);
        c.fill();

        // Skill bars on right of avatar
        c.fillStyle = 'rgba(100, 116, 139, 0.45)';
        c.fillRect(ox + 276, 268, 68, 8);
        c.fillRect(ox + 276, 286, 54, 8);
        c.fillRect(ox + 276, 304, 62, 8);
        c.fillRect(ox + 276, 322, 42, 8);
      });
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createRadialGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.42, midHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// 3D Stage Component (Three.js + RoomEnvironment + Software-GL Pacing)
// ---------------------------------------------------------------------------

interface Lens3DStageProps {
  activePreset: CameraPresetKey;
  isPlaying: boolean;
  reducedMotion: boolean;
}

const Lens3DStage: React.FC<Lens3DStageProps> = ({
  activePreset,
  isPlaying,
  reducedMotion,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const presetRef = useRef<CameraPresetKey>(activePreset);
  const playingRef = useRef<boolean>(isPlaying);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    presetRef.current = activePreset;
  }, [activePreset]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    // Software-WebGL probe
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer|Mesa/i.test(rendererStr);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070d);
    scene.fog = new THREE.FogExp2(0x04070d, 0.036);

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 100);
    camera.position.set(0, 0.85, 13.4);
    camera.lookAt(0, -0.05, 0);

    // PMREM studio environment so chrome collars & glass chambers have crisp highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const disposables: {
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
      textures: THREE.Texture[];
    } = {
      geometries: [],
      materials: [],
      textures: [],
    };

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposables.textures.push(t);
      return t;
    };

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    // -----------------------------------------------------------------------
    // Lighting Rig
    // -----------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x061018, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.1);
    keyLight.position.set(2.5, 8.5, 7.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 1.35);
    rimLight.position.set(0, 5.5, -7.5);
    scene.add(rimLight);

    const emeraldPoint = new THREE.PointLight(0x22c55e, 18, 16, 1.5);
    emeraldPoint.position.set(-5.6, 0.3, 2.2);
    scene.add(emeraldPoint);

    const amberPoint = new THREE.PointLight(0xf59e0b, 10, 8, 1.6);
    amberPoint.position.set(-3.1, 0.1, 1.1);
    scene.add(amberPoint);

    const pearlPoint = new THREE.PointLight(0xffffff, 22, 16, 1.4);
    pearlPoint.position.set(5.6, 0.4, 2.4);
    scene.add(pearlPoint);

    // -----------------------------------------------------------------------
    // Studio Floor & Colored Energy Reflections
    // -----------------------------------------------------------------------
    const floorGeo = trackGeo(new THREE.PlaneGeometry(42, 22));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x060a11,
        roughness: 0.24,
        metalness: 0.68,
        envMapIntensity: 0.6,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -2.45;
    scene.add(floorMesh);

    const emeraldFloorTex = trackTex(createRadialGlowTexture('rgba(34,197,94,0.42)', 'rgba(16,185,129,0.16)'));
    const silverFloorTex = trackTex(createRadialGlowTexture('rgba(203,213,225,0.22)', 'rgba(148,163,184,0.08)'));
    const whiteFloorTex = trackTex(createRadialGlowTexture('rgba(255,255,255,0.48)', 'rgba(226,232,240,0.18)'));

    const makeGlowPlane = (tex: THREE.CanvasTexture, x: number, w: number, h: number) => {
      const geo = trackGeo(new THREE.PlaneGeometry(w, h));
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, -2.43, 0.15);
      scene.add(mesh);
    };
    makeGlowPlane(emeraldFloorTex, -5.6, 8.5, 5.4);
    makeGlowPlane(silverFloorTex, 0, 9.0, 4.2);
    makeGlowPlane(whiteFloorTex, 5.8, 8.5, 5.4);

    // -----------------------------------------------------------------------
    // Left Object: Emerald Binary Ingestion Sphere
    // -----------------------------------------------------------------------
    const leftSphereGroup = new THREE.Group();
    leftSphereGroup.position.set(-6.15, 0, 0);
    scene.add(leftSphereGroup);

    const binaryTex = trackTex(createBinarySphereTexture());
    binaryTex.anisotropy = maxAnisotropy;

    const coreEmeraldGeo = trackGeo(new THREE.SphereGeometry(2.02, 44, 32));
    const coreEmeraldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x052e16,
        emissive: 0x0d9448,
        emissiveIntensity: 0.7,
        roughness: 0.35,
        metalness: 0.1,
      })
    );
    leftSphereGroup.add(new THREE.Mesh(coreEmeraldGeo, coreEmeraldMat));

    const binaryShellGeo = trackGeo(new THREE.SphereGeometry(2.13, 48, 36));
    const binaryShellMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: binaryTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const binaryShellMesh = new THREE.Mesh(binaryShellGeo, binaryShellMat);
    leftSphereGroup.add(binaryShellMesh);

    // Outer subtle wireframe meridian halo
    const wireGeo = trackGeo(new THREE.SphereGeometry(2.22, 24, 16));
    const wireMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const wireSphere = new THREE.Mesh(wireGeo, wireMat);
    leftSphereGroup.add(wireSphere);

    // Precessing orbital rings around the binary sphere
    const orbitalRingGeo = trackGeo(new THREE.TorusGeometry(2.42, 0.016, 12, 84));
    const orbitalRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x86efac,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const orbitalRingA = new THREE.Mesh(orbitalRingGeo, orbitalRingMat);
    orbitalRingA.rotation.set(Math.PI / 3, 0.3, 0);
    leftSphereGroup.add(orbitalRingA);

    const orbitalRingB = new THREE.Mesh(orbitalRingGeo, orbitalRingMat);
    orbitalRingB.rotation.set(-Math.PI / 4, -0.5, 0.4);
    leftSphereGroup.add(orbitalRingB);

    // Emerald glow sprite aura behind left sphere
    const emeraldAuraGeo = trackGeo(new THREE.PlaneGeometry(7.2, 7.2));
    const emeraldAuraMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: emeraldFloorTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const emeraldAura = new THREE.Mesh(emeraldAuraGeo, emeraldAuraMat);
    emeraldAura.position.z = -1.6;
    leftSphereGroup.add(emeraldAura);

    // -----------------------------------------------------------------------
    // Right Object: Pearlescent Intelligence Output Sphere
    // -----------------------------------------------------------------------
    const rightSphereGroup = new THREE.Group();
    rightSphereGroup.position.set(6.15, 0, 0);
    scene.add(rightSphereGroup);

    const hudTex = trackTex(createIntelligenceHudTexture());
    hudTex.anisotropy = maxAnisotropy;

    const pearlCoreGeo = trackGeo(new THREE.SphereGeometry(2.08, 48, 36));
    const pearlCoreMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
      })
    );
    rightSphereGroup.add(new THREE.Mesh(pearlCoreGeo, pearlCoreMat));

    const hudShellGeo = trackGeo(new THREE.SphereGeometry(2.14, 48, 36));
    const hudShellMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: hudTex,
        transparent: true,
        opacity: 0.88,
      })
    );
    const hudShellMesh = new THREE.Mesh(hudShellGeo, hudShellMat);
    hudShellMesh.rotation.y = -Math.PI * 0.55;
    rightSphereGroup.add(hudShellMesh);

    const whiteAuraGeo = trackGeo(new THREE.PlaneGeometry(7.8, 7.8));
    const whiteAuraMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: whiteFloorTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const whiteAura = new THREE.Mesh(whiteAuraGeo, whiteAuraMat);
    whiteAura.position.z = -1.5;
    rightSphereGroup.add(whiteAura);

    // -----------------------------------------------------------------------
    // Center Object: Precision Multi-Stage LENS Optical Conduit
    // -----------------------------------------------------------------------
    const conduitGroup = new THREE.Group();
    scene.add(conduitGroup);

    const titaniumWhiteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8edf3,
        roughness: 0.24,
        metalness: 0.36,
        envMapIntensity: 1.2,
      })
    );
    const brushedChromeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.12,
        metalness: 0.95,
        envMapIntensity: 1.5,
      })
    );
    const darkAnodizedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.42,
        metalness: 0.72,
      })
    );
    const borosilicateGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xeff6ff,
        roughness: 0.05,
        metalness: 0.04,
        transparent: true,
        opacity: 0.26,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: 2.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const addCylinderX = (
      radiusTop: number,
      radiusBottom: number,
      length: number,
      x: number,
      mat: THREE.Material,
      openEnded = false,
      radialSegments = 48
    ) => {
      const geo = trackGeo(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, length, radialSegments, 1, openEnded)
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.x = x;
      conduitGroup.add(mesh);
      return mesh;
    };

    // Left Intake Flange Collar (slotted machined titanium + chrome clamp)
    addCylinderX(0.76, 0.76, 0.26, -2.92, titaniumWhiteMat);
    addCylinderX(0.79, 0.79, 0.06, -3.05, brushedChromeMat);
    addCylinderX(0.68, 0.68, 0.14, -2.74, darkAnodizedMat);
    addCylinderX(0.73, 0.73, 0.22, -2.56, titaniumWhiteMat);
    addCylinderX(0.75, 0.75, 0.08, -2.41, brushedChromeMat);

    // Radial machined slots/ports on left intake collar
    const boltGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.055, 0.055));
    const slotCount = 12;
    for (let i = 0; i < slotCount; i++) {
      const angle = (i / slotCount) * Math.PI * 2;
      const slot = new THREE.Mesh(boltGeo, darkAnodizedMat);
      slot.position.set(-2.92, Math.cos(angle) * 0.74, Math.sin(angle) * 0.74);
      slot.rotation.x = angle;
      conduitGroup.add(slot);

      const rightSlot = new THREE.Mesh(boltGeo, darkAnodizedMat);
      rightSlot.position.set(2.92, Math.cos(angle) * 0.74, Math.sin(angle) * 0.74);
      rightSlot.rotation.x = angle;
      conduitGroup.add(rightSlot);
    }

    // Chamber 1: Left Glass Cylinder
    addCylinderX(0.62, 0.62, 0.92, -1.91, borosilicateGlassMat, true);
    // Clamping ring between Chamber 1 & 2
    addCylinderX(0.70, 0.70, 0.18, -1.36, titaniumWhiteMat);
    addCylinderX(0.73, 0.73, 0.06, -1.45, brushedChromeMat);
    addCylinderX(0.73, 0.73, 0.06, -1.27, brushedChromeMat);

    // Chamber 2: Central Glass Cylinder
    addCylinderX(0.60, 0.60, 1.32, -0.61, borosilicateGlassMat, true);
    // Clamping collar before Mid-Barrel Housing
    addCylinderX(0.70, 0.70, 0.18, 0.14, brushedChromeMat);

    // Solid Machined Titanium Mid-Right Housing Module (matches reference)
    addCylinderX(0.72, 0.72, 1.12, 0.79, titaniumWhiteMat);
    addCylinderX(0.74, 0.74, 0.06, 0.42, darkAnodizedMat);
    addCylinderX(0.74, 0.74, 0.05, 1.18, brushedChromeMat);
    addCylinderX(0.70, 0.70, 0.16, 1.44, brushedChromeMat);

    // Chamber 3: Right Glass Cylinder
    addCylinderX(0.62, 0.62, 0.94, 1.99, borosilicateGlassMat, true);

    // Right Exhaust Flange Collar
    addCylinderX(0.75, 0.75, 0.08, 2.48, brushedChromeMat);
    addCylinderX(0.73, 0.73, 0.22, 2.63, titaniumWhiteMat);
    addCylinderX(0.68, 0.68, 0.14, 2.78, darkAnodizedMat);
    addCylinderX(0.76, 0.76, 0.24, 2.94, titaniumWhiteMat);
    addCylinderX(0.79, 0.79, 0.06, 3.06, brushedChromeMat);

    // Internal Optical Focusing Rings & Glowing Aperture Lenses
    const apertureSpecs: Array<{ x: number; r: number; color: number }> = [
      { x: -2.92, r: 0.56, color: 0xa3e635 },
      { x: -1.91, r: 0.46, color: 0xfde68a },
      { x: -1.36, r: 0.48, color: 0xe2e8f0 },
      { x: -0.61, r: 0.44, color: 0xf8fafc },
      { x: 0.14, r: 0.48, color: 0xf8fafc },
      { x: 1.99, r: 0.46, color: 0xfef3c7 },
      { x: 2.92, r: 0.56, color: 0xffffff },
    ];

    const apertureRings: THREE.Mesh[] = [];
    apertureSpecs.forEach(({ x, r, color }) => {
      const torusGeo = trackGeo(new THREE.TorusGeometry(r, 0.032, 16, 48));
      const torusMat = trackMat(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.85,
        })
      );
      const ring = new THREE.Mesh(torusGeo, torusMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = x;
      conduitGroup.add(ring);
      apertureRings.push(ring);

      // Precision glass lens disc inside aperture
      const discGeo = trackGeo(new THREE.CircleGeometry(r * 0.94, 36));
      const discMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.05,
          metalness: 0.1,
          transparent: true,
          opacity: 0.18,
          clearcoat: 1.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.y = Math.PI / 2;
      disc.position.x = x;
      conduitGroup.add(disc);
    });

    // Central luminous optical data-core beam running down axis
    const coreBeamGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 6.2, 24, 1, true));
    const coreBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const coreBeam = new THREE.Mesh(coreBeamGeo, coreBeamMat);
    coreBeam.rotation.z = Math.PI / 2;
    conduitGroup.add(coreBeam);

    // -----------------------------------------------------------------------
    // Dynamic Flowing Fiber Strands & Instanced Photon Packets
    // -----------------------------------------------------------------------
    const leftCurves: THREE.CatmullRomCurve3[] = [];
    const rightCurves: THREE.CatmullRomCurve3[] = [];

    const leftPalette = [0x22c55e, 0x4ade80, 0x84cc16, 0xfbbf24, 0xf59e0b, 0xef4444];
    const leftStrandCount = 26;
    for (let i = 0; i < leftStrandCount; i++) {
      const angle = (i / leftStrandCount) * Math.PI * 2 + (i % 3) * 0.18;
      const spreadY = Math.sin(angle) * (1.2 + (i % 4) * 0.32);
      const spreadZ = Math.cos(angle) * (0.9 + (i % 3) * 0.28);
      const targetY = Math.sin(angle) * 0.44;
      const targetZ = Math.cos(angle) * 0.44;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.45, spreadY, spreadZ),
        new THREE.Vector3(-3.85, spreadY * 0.72, spreadZ * 0.75),
        new THREE.Vector3(-3.35, targetY * 1.15, targetZ * 1.15),
        new THREE.Vector3(-2.78, targetY * 0.65, targetZ * 0.65),
      ]);
      leftCurves.push(curve);

      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 28, i % 5 === 0 ? 0.018 : 0.011, 6, false));
      const tubeMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: leftPalette[i % leftPalette.length],
          transparent: true,
          opacity: i % 4 === 0 ? 0.88 : 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    const rightPalette = [0xffffff, 0xf8fafc, 0xfef3c7, 0xfde68a];
    const rightStrandCount = 24;
    for (let i = 0; i < rightStrandCount; i++) {
      const angle = (i / rightStrandCount) * Math.PI * 2 + (i % 2) * 0.22;
      const startY = Math.sin(angle) * 0.44;
      const startZ = Math.cos(angle) * 0.44;
      const endY = Math.sin(angle) * (1.25 + (i % 4) * 0.3);
      const endZ = Math.cos(angle) * (0.95 + (i % 3) * 0.26);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.78, startY * 0.65, startZ * 0.65),
        new THREE.Vector3(3.35, startY * 1.15, startZ * 1.15),
        new THREE.Vector3(3.9, endY * 0.75, endZ * 0.75),
        new THREE.Vector3(4.5, endY, endZ),
      ]);
      rightCurves.push(curve);

      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 28, i % 5 === 0 ? 0.017 : 0.01, 6, false));
      const tubeMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: rightPalette[i % rightPalette.length],
          transparent: true,
          opacity: i % 3 === 0 ? 0.85 : 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    // Instanced traveling photon packets along left curves, conduit core, & right curves
    const leftPacketCount = 140;
    const rightPacketCount = 130;
    const corePacketCount = 70;
    const packetGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.032, 0.032));

    const leftPacketsMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const leftPackets = new THREE.InstancedMesh(packetGeo, leftPacketsMat, leftPacketCount);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < leftPacketCount; i++) {
      tmpColor.setHex(leftPalette[i % leftPalette.length]);
      leftPackets.setColorAt(i, tmpColor);
    }
    if (leftPackets.instanceColor) leftPackets.instanceColor.needsUpdate = true;
    scene.add(leftPackets);

    const rightPacketsMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const rightPackets = new THREE.InstancedMesh(packetGeo, rightPacketsMat, rightPacketCount);
    for (let i = 0; i < rightPacketCount; i++) {
      tmpColor.setHex(rightPalette[i % rightPalette.length]);
      rightPackets.setColorAt(i, tmpColor);
    }
    if (rightPackets.instanceColor) rightPackets.instanceColor.needsUpdate = true;
    scene.add(rightPackets);

    const corePacketsMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const corePackets = new THREE.InstancedMesh(packetGeo, corePacketsMat, corePacketCount);
    scene.add(corePackets);

    // Pre-allocated metadata & scratch math objects (zero GC per frame)
    const leftMeta = Array.from({ length: leftPacketCount }, (_, i) => ({
      curveIdx: i % leftCurves.length,
      offset: (i * 0.137) % 1,
      speed: 0.26 + (i % 7) * 0.045,
      scale: 0.7 + (i % 4) * 0.25,
    }));
    const rightMeta = Array.from({ length: rightPacketCount }, (_, i) => ({
      curveIdx: i % rightCurves.length,
      offset: (i * 0.173) % 1,
      speed: 0.28 + (i % 6) * 0.045,
      scale: 0.7 + (i % 4) * 0.24,
    }));
    const coreMeta = Array.from({ length: corePacketCount }, (_, i) => ({
      offset: (i * 0.119) % 1,
      speed: 0.22 + (i % 5) * 0.05,
      radius: ((i % 9) / 9) * 0.28,
      angle: (i * 2.39996) % (Math.PI * 2),
      scale: 0.75 + (i % 3) * 0.25,
    }));

    const _pos = new THREE.Vector3();
    const _tan = new THREE.Vector3();
    const _lookAtTarget = new THREE.Vector3();
    const _dummy = new THREE.Object3D();
    const _camDesiredPos = new THREE.Vector3(0, 0.85, 13.4);
    const _camCurrentTarget = new THREE.Vector3(0, -0.05, 0);
    const _camDesiredTarget = new THREE.Vector3(0, -0.05, 0);

    // Pointer hover parallax
    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const handlePointerLeave = () => {
      pointerX = 0;
      pointerY = 0;
    };
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 320);
      const h = Math.max(entry.contentRect.height, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop with software-GL afterDraw pacing
    let animId = 0;
    let timerId: number | null = null;
    let disposed = false;
    let lastTime = performance.now();
    let simTime = 0;

    const safeUnit = (val: number): number => {
      if (!Number.isFinite(val)) return 0.5;
      const mod = ((val % 1) + 1) % 1;
      return THREE.MathUtils.clamp(mod, 0.0001, 0.9999);
    };

    const updatePackets = (t: number) => {
      const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;

      for (let i = 0; i < leftPacketCount; i++) {
        const m = leftMeta[i];
        const u = safeUnit(m.offset + safeT * m.speed);
        const curve = leftCurves[m.curveIdx];
        curve.getPointAt(u, _pos);
        curve.getTangentAt(u, _tan);
        _dummy.position.copy(_pos);
        _lookAtTarget.copy(_pos).add(_tan);
        _dummy.lookAt(_lookAtTarget);
        _dummy.scale.set(m.scale, m.scale, m.scale * 1.8);
        _dummy.updateMatrix();
        leftPackets.setMatrixAt(i, _dummy.matrix);
      }
      leftPackets.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < rightPacketCount; i++) {
        const m = rightMeta[i];
        const u = safeUnit(m.offset + safeT * m.speed);
        const curve = rightCurves[m.curveIdx];
        curve.getPointAt(u, _pos);
        curve.getTangentAt(u, _tan);
        _dummy.position.copy(_pos);
        _lookAtTarget.copy(_pos).add(_tan);
        _dummy.lookAt(_lookAtTarget);
        _dummy.scale.set(m.scale, m.scale, m.scale * 1.8);
        _dummy.updateMatrix();
        rightPackets.setMatrixAt(i, _dummy.matrix);
      }
      rightPackets.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < corePacketCount; i++) {
        const m = coreMeta[i];
        const u = safeUnit(m.offset + safeT * m.speed);
        const x = -2.85 + u * 5.7;
        const swirl = m.angle + safeT * 1.2;
        _dummy.position.set(x, Math.sin(swirl) * m.radius, Math.cos(swirl) * m.radius);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(m.scale * 1.6, m.scale * 0.7, m.scale * 0.7);
        _dummy.updateMatrix();
        corePackets.setMatrixAt(i, _dummy.matrix);
      }
      corePackets.instanceMatrix.needsUpdate = true;
    };

    // Seed initial positions so paused / reduced-motion renders cleanly
    updatePackets(0.42);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          if (!disposed) animId = requestAnimationFrame(tick);
        }, 28);
      } else {
        animId = requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const rawDt = Number.isFinite(now) ? (now - lastTime) / 1000 : 0.016;
      const dt = Math.max(0, Math.min(rawDt, 0.05));
      lastTime = Number.isFinite(now) ? now : lastTime;

      const animateMotion = playingRef.current && !reducedMotionRef.current;
      if (animateMotion) {
        simTime += dt;
        binaryShellMesh.rotation.y = simTime * 0.16;
        wireSphere.rotation.y = -simTime * 0.08;
        orbitalRingA.rotation.z = simTime * 0.22;
        orbitalRingB.rotation.z = -simTime * 0.18;
        hudShellMesh.rotation.y = -Math.PI * 0.55 + Math.sin(simTime * 0.35) * 0.16;

        apertureRings.forEach((ring, idx) => {
          const pulse = 1 + Math.sin(simTime * 2.4 - idx * 0.65) * 0.025;
          ring.scale.set(pulse, pulse, 1);
        });

        updatePackets(simTime);
      }

      // Smooth damped camera transitions between Apple keynote presets + subtle pointer parallax
      const activeCam = CAMERA_PRESETS.find((p) => p.key === presetRef.current) || CAMERA_PRESETS[0];
      const parallaxScale = reducedMotionRef.current ? 0 : 0.48;
      _camDesiredPos.set(
        activeCam.position[0] + pointerX * parallaxScale,
        activeCam.position[1] - pointerY * parallaxScale * 0.55,
        activeCam.position[2]
      );
      _camDesiredTarget.set(...activeCam.target);

      const dampFactor = 4.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camDesiredPos.x, dampFactor, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camDesiredPos.y, dampFactor, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camDesiredPos.z, dampFactor, dt);

      _camCurrentTarget.x = THREE.MathUtils.damp(_camCurrentTarget.x, _camDesiredTarget.x, dampFactor, dt);
      _camCurrentTarget.y = THREE.MathUtils.damp(_camCurrentTarget.y, _camDesiredTarget.y, dampFactor, dt);
      _camCurrentTarget.z = THREE.MathUtils.damp(_camCurrentTarget.z, _camDesiredTarget.z, dampFactor, dt);
      camera.lookAt(_camCurrentTarget);

      renderer.render(scene, camera);
      scheduleNext();
    };

    animId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      if (timerId !== null) clearTimeout(timerId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="relative flex h-[380px] sm:h-[460px] w-full items-center justify-center bg-[#04070D] px-6 text-center">
        <div className="max-w-lg space-y-3">
          <Sparkles className="mx-auto h-8 w-8 text-emerald-400" />
          <p className="font-display text-lg font-semibold text-white">
            LENS Neural Pipeline Architecture
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            Interactive 3D view is unavailable in this browser context. Explore the full data
            ingestion, LSTM forecasting, XGBoost readiness, and career-matching pipeline below.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="relative h-[380px] sm:h-[450px] lg:h-[510px] w-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D visualization of the Talent IQ LENS pipeline"
    />
  );
};

// ---------------------------------------------------------------------------
// Main Keynote Section Component
// ---------------------------------------------------------------------------

export const LensShowcaseSection: React.FC = () => {
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('overview');
  const [isPlaying, setIsPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ml-engine');
  const [techFilter, setTechFilter] = useState<TechCategory>('all');

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const currentPresetObj =
    CAMERA_PRESETS.find((p) => p.key === activePreset) || CAMERA_PRESETS[0];

  const selectedNode =
    PIPELINE_NODES.find((n) => n.id === selectedNodeId) || PIPELINE_NODES[5];

  const filteredTech =
    techFilter === 'all'
      ? TECHNOLOGIES_MATRIX
      : TECHNOLOGIES_MATRIX.filter((row) => row.category === techFilter);

  return (
    <section id="lens" className="mx-auto max-w-7xl px-6 py-20 lg:py-28">
      {/* Apple Keynote Section Opener */}
      <div className="max-w-3xl space-y-3 mb-10">
        <p className="text-sm font-semibold text-[#0071e3]">
          Introducing Talent IQ LENS
        </p>
        <h2
          className="font-display font-bold text-[#1d1d1f] leading-[1.06]"
          style={{
            fontSize: 'clamp(2rem, 3.6vw, 3.2rem)',
            textWrap: 'balance',
          }}
        >
          Learning Evaluation &amp; Neural Skill Prediction.
        </h2>
        <p className="text-base leading-relaxed text-[#6E6E73]">
          LENS — Student Intelligence, Performance Prediction &amp; Career Guidance Engine. Built to
          transform historical exam performance, attendance, and response telemetry into forward-looking
          academic forecasts and verified career roadmaps.
        </p>
      </div>

      {/* Monolithic Dark Apple Optical Keynote Stage */}
      <div className="rounded-[28px] overflow-hidden border border-white/[0.1] bg-[#04070D] shadow-[0_30px_90px_-18px_rgba(2,6,23,0.48)]">
        {/* Top Specular Header Lockup (Matches Reference Optical Composition) */}
        <div className="relative pt-8 sm:pt-10 pb-2 px-6 text-center bg-gradient-to-b from-[#070B13] to-[#04070D]">
          <div className="mx-auto flex max-w-4xl items-center justify-center gap-5 sm:gap-10">
            <div
              className="hidden sm:block h-[2px] flex-1"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.2) 35%, rgba(255,255,255,0.92) 92%, rgba(255,255,255,0) 100%)',
              }}
            />
            <h3
              className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-[0.55em] pl-[0.55em] select-none"
              style={{ textShadow: '0 0 24px rgba(255,255,255,0.28)' }}
            >
              LENS
            </h3>
            <div
              className="hidden sm:block h-[2px] flex-1"
              style={{
                background:
                  'linear-gradient(270deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.2) 35%, rgba(255,255,255,0.92) 92%, rgba(255,255,255,0) 100%)',
              }}
            />
          </div>
          <p className="mt-2.5 text-xs sm:text-sm font-normal tracking-[0.22em] text-slate-300">
            Learning Evaluation &amp; Neural Skill Prediction
          </p>
        </div>

        {/* Pure Unobstructed 3D WebGL Canvas (No backdrop-filter overlays over canvas) */}
        <Lens3DStage
          activePreset={activePreset}
          isPlaying={isPlaying}
          reducedMotion={reducedMotion}
        />

        {/* Solid Dark Keynote Stage Control Dock (Below Canvas) */}
        <div className="border-t border-white/[0.08] bg-[#070B13] px-5 sm:px-7 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {CAMERA_PRESETS.map((preset) => {
              const active = preset.key === activePreset;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => setActivePreset(preset.key)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                    active
                      ? 'bg-white text-[#04070D] font-semibold'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white border border-white/[0.08]'
                  }`}
                >
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#0071e3]' : 'text-slate-400'}`}>
                    {preset.code}
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-4">
            <p className="text-xs text-slate-400 max-w-md hidden sm:block">
              {currentPresetObj.summary}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.12] transition-colors"
                aria-label={isPlaying ? 'Pause stream animation' : 'Play stream animation'}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              {activePreset !== 'overview' && (
                <button
                  type="button"
                  onClick={() => setActivePreset('overview')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.12] transition-colors"
                  aria-label="Reset camera view"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Architecture & Intelligence Chapters Below 3D Hero */}
      <div className="mt-20 space-y-20">
        {/* Chapter 1: What LENS Will Do with Student Data */}
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/[0.08] pb-5">
            <div>
              <p className="font-mono text-xs font-semibold text-[#0071e3] uppercase tracking-wider">
                Core Intelligence Scope
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1d1d1f] mt-1">
                What LENS Will Do with Student Data
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#6E6E73] max-w-md">
              Five specialized analytical layers transform raw scores into longitudinal predictions
              and concrete placement actions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {LENS_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.code}
                  className={`apple-card-static p-7 flex flex-col justify-between space-y-5 ${
                    cap.wide ? 'md:col-span-3' : 'md:col-span-2'
                  }`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#0071e3] tabular-nums">
                        {cap.code} · {cap.subtitle}
                      </span>
                      <Icon className="h-5 w-5 text-[#6E6E73] shrink-0" />
                    </div>
                    <h4 className="font-display text-xl font-bold text-[#1d1d1f]">
                      {cap.title}
                    </h4>
                    <p className="text-sm leading-relaxed text-[#6E6E73]">
                      {cap.description}
                    </p>
                  </div>
                  <p className="border-t border-black/[0.06] pt-3.5 text-xs text-[#86868B] leading-relaxed">
                    {cap.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chapter 2: Interactive LENS Pipeline Architecture */}
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/[0.08] pb-5">
            <div>
              <p className="font-mono text-xs font-semibold text-[#0071e3] uppercase tracking-wider">
                Data-to-Decision Architecture
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1d1d1f] mt-1">
                Interactive LENS Pipeline
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#6E6E73] max-w-md">
              Select any node in the pipeline to inspect its exact model inputs, engine, and output
              artifacts.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Pipeline Flow Schematic (Mirrors Reference Mermaid Architecture) */}
            <div className="lg:col-span-8 apple-card-static p-6 sm:p-8 space-y-6">
              {/* Row 1: Linear Ingestion Spine */}
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#86868B] mb-3">
                  Stage 01 — Ingestion &amp; Profile Engineering
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-stretch">
                  {(['sheets', 'apps-script', 'consolidation', 'features', 'profile'] as const).map(
                    (id, idx) => {
                      const node = PIPELINE_NODES.find((n) => n.id === id)!;
                      const active = selectedNodeId === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`relative rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-[#0071e3] bg-[#0071e3]/[0.07] shadow-[0_2px_12px_rgba(0,113,227,0.12)]'
                              : 'border-black/[0.08] bg-[#F8FAFC] hover:border-[#0071e3]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-mono text-[10px] font-semibold text-[#0071e3] tabular-nums">
                              {node.step}
                            </span>
                            {idx < 4 && (
                              <ArrowRight className="hidden sm:block h-3 w-3 text-[#86868B]" />
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[#1d1d1f] leading-snug">
                            {node.title}
                          </p>
                          <p className="text-[10px] text-[#6E6E73] mt-1">{node.engine}</p>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Row 2: Parallel ML Prediction & Industry Benchmarking */}
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#86868B] mb-3">
                  Stage 02 — Dual Neural &amp; Gradient Prediction + Skill Benchmarking
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
                  <div className="sm:col-span-3 flex">
                    {(() => {
                      const node = PIPELINE_NODES.find((n) => n.id === 'ml-engine')!;
                      const active = selectedNodeId === node.id;
                      return (
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                            active
                              ? 'border-[#0071e3] bg-[#0071e3]/[0.07] shadow-[0_2px_12px_rgba(0,113,227,0.12)]'
                              : 'border-black/[0.08] bg-[#F8FAFC] hover:border-[#0071e3]/45'
                          }`}
                        >
                          <span className="font-mono text-[10px] font-semibold text-[#0071e3] tabular-nums">
                            {node.step} · Hub
                          </span>
                          <p className="text-xs font-semibold text-[#1d1d1f] mt-1">{node.title}</p>
                          <p className="text-[10px] text-[#6E6E73] mt-1">{node.engine}</p>
                        </button>
                      );
                    })()}
                  </div>

                  <div className="sm:col-span-5 grid grid-rows-2 gap-2.5">
                    {(['lstm', 'xgboost'] as const).map((id) => {
                      const node = PIPELINE_NODES.find((n) => n.id === id)!;
                      const active = selectedNodeId === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`rounded-xl border px-3.5 py-2.5 text-left transition-all flex items-center justify-between gap-3 ${
                            active
                              ? 'border-[#0071e3] bg-[#0071e3]/[0.07] shadow-[0_2px_12px_rgba(0,113,227,0.12)]'
                              : 'border-black/[0.08] bg-[#F8FAFC] hover:border-[#0071e3]/45'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#1d1d1f]">{node.title}</p>
                            <p className="text-[10px] text-[#6E6E73]">{node.engine}</p>
                          </div>
                          <span className="font-mono text-[10px] text-[#0071e3] tabular-nums shrink-0">
                            {node.step}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="sm:col-span-4 grid grid-rows-2 gap-2.5">
                    {(['company-reqs', 'skill-gap'] as const).map((id) => {
                      const node = PIPELINE_NODES.find((n) => n.id === id)!;
                      const active = selectedNodeId === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`rounded-xl border px-3.5 py-2.5 text-left transition-all flex items-center justify-between gap-3 ${
                            active
                              ? 'border-[#0071e3] bg-[#0071e3]/[0.07] shadow-[0_2px_12px_rgba(0,113,227,0.12)]'
                              : 'border-black/[0.08] bg-[#F8FAFC] hover:border-[#0071e3]/45'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#1d1d1f]">{node.title}</p>
                            <p className="text-[10px] text-[#6E6E73]">{node.engine}</p>
                          </div>
                          <span className="font-mono text-[10px] text-[#0071e3] tabular-nums shrink-0">
                            {node.step}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Row 3: Decision Engines & Delivery */}
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#86868B] mb-3">
                  Stage 03 — Career Matching, Recommendations &amp; Final Delivery
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
                  {(['career-match', 'recommender', 'outputs'] as const).map((id) => {
                    const node = PIPELINE_NODES.find((n) => n.id === id)!;
                    const active = selectedNodeId === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? 'border-[#0071e3] bg-[#0071e3]/[0.07] shadow-[0_2px_12px_rgba(0,113,227,0.12)]'
                            : 'border-black/[0.08] bg-[#F8FAFC] hover:border-[#0071e3]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[10px] font-semibold text-[#0071e3] tabular-nums">
                            {node.step} · {node.stage}
                          </span>
                          <GitBranch className="h-3.5 w-3.5 text-[#86868B]" />
                        </div>
                        <p className="text-xs font-semibold text-[#1d1d1f]">{node.title}</p>
                        <p className="text-[10px] text-[#6E6E73] mt-1">{node.engine}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selected Node Architectural Inspector */}
            <div className="lg:col-span-4 apple-card-static p-7 space-y-5">
              <div className="flex items-center justify-between border-b border-black/[0.06] pb-4">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#0071e3] tabular-nums">
                    NODE {selectedNode.step} · {selectedNode.stage.toUpperCase()}
                  </span>
                  <h4 className="font-display text-xl font-bold text-[#1d1d1f] mt-1">
                    {selectedNode.title}
                  </h4>
                </div>
                <Cpu className="h-5 w-5 text-[#0071e3] shrink-0" />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#86868B]">
                  Execution Engine
                </p>
                <p className="text-sm font-semibold text-[#1d1d1f]">{selectedNode.engine}</p>
              </div>

              <p className="text-sm leading-relaxed text-[#6E6E73]">
                {selectedNode.description}
              </p>

              <div className="space-y-3 border-t border-black/[0.06] pt-4 text-xs">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#86868B] mb-1.5">
                    Inputs Consumed
                  </p>
                  <div className="space-y-1">
                    {selectedNode.inputs.map((item) => (
                      <div key={item} className="flex items-center gap-2 text-[#1d1d1f]">
                        <Database className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#86868B] mb-1.5">
                    Outputs Produced
                  </p>
                  <div className="space-y-1">
                    {selectedNode.outputs.map((item) => (
                      <div key={item} className="flex items-center gap-2 text-[#137333] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chapter 3: Technologies & Their Functions */}
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/[0.08] pb-5">
            <div>
              <p className="font-mono text-xs font-semibold text-[#0071e3] uppercase tracking-wider">
                Engineering Stack
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1d1d1f] mt-1">
                Technologies &amp; Their Functions
              </h3>
            </div>

            <div className="apple-segmented-container inline-flex self-start">
              {(
                [
                  { id: 'all', label: 'All (14)' },
                  { id: 'data', label: 'Data & Storage' },
                  { id: 'ml', label: 'ML & Neural' },
                  { id: 'delivery', label: 'Matching & API' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTechFilter(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    techFilter === tab.id
                      ? 'apple-segmented-item-active'
                      : 'text-[#6E6E73] hover:text-[#1d1d1f] font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="apple-card-static overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.08] bg-[#F8FAFC] text-[11px] font-mono uppercase tracking-wider text-[#6E6E73]">
                    <th className="py-3.5 pl-6 pr-4 w-16">#</th>
                    <th className="py-3.5 px-4 min-w-[220px]">Technology</th>
                    <th className="py-3.5 px-4 min-w-[160px]">Layer</th>
                    <th className="py-3.5 pl-4 pr-6">What It Does with Student Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-sm">
                  {filteredTech.map((row, idx) => (
                    <tr
                      key={row.technology}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3.5 pl-6 pr-4 font-mono text-xs text-[#86868B] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#1d1d1f]">
                        {row.technology}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#0071e3]">
                        {row.layer}
                      </td>
                      <td className="py-3.5 pl-4 pr-6 text-[#6E6E73] leading-relaxed">
                        {row.functionText}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Chapter 4: Final LENS Output for Every Student */}
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/[0.08] pb-5">
            <div>
              <p className="font-mono text-xs font-semibold text-[#0071e3] uppercase tracking-wider">
                Student Deliverables
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1d1d1f] mt-1">
                Final LENS Output for Every Student
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
              <Layers className="h-4 w-4 text-[#0071e3]" />
              <span className="font-mono tabular-nums">9 unified student intelligence artifacts</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FINAL_STUDENT_OUTPUTS.map((item) => (
              <div
                key={item.num}
                className="apple-card p-6 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[#0071e3] tabular-nums">
                      {item.num}
                    </span>
                    <Target className="h-4 w-4 text-[#86868B]" />
                  </div>
                  <h4 className="font-display text-base font-bold text-[#1d1d1f]">
                    {item.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-[#6E6E73]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Architectural Modeling Note */}
          <div className="apple-card-static p-6 sm:p-7 flex items-start gap-4 border border-black/[0.08]">
            <Activity className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#0071e3]">
                Architectural Separation Principle
              </p>
              <p className="text-sm leading-relaxed text-[#1d1d1f]">
                LSTM forecasts performance trends; it does not directly determine a student&apos;s
                career suitability. Career matching and recommendations rely on separate
                NLP skill-matching and decision logic.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
