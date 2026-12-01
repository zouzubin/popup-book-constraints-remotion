// Video.tsx — Remotion composition: Three.js pop-up book (via @remotion/three),
// paper caption strip synced to the narration cues, stop-motion flicker + grain.
import React, { useEffect, useMemo } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { createWorld } from './scene';

// narration cues (SRT #64–#79 of the source talk, times relative to the clip)
const CUES = [
  { start: 0.0, end: 3.5, text: '我通常不会给Omni模型直接写提示词' },
  { start: 3.8, end: 6.3, text: '而是反复和 Gemini 对话' },
  { start: 6.3, end: 8.9, text: '产生一套视频生成提示词' },
  { start: 8.9, end: 11.366, text: '例如我会从不同的角度进行约束' },
  { start: 11.5, end: 14.033, text: '例如世界观和故事背景层面' },
  { start: 14.1, end: 15.966, text: '这条片子的时间跨度' },
  { start: 16.1, end: 19.0, text: '每个镜头都有哪些特殊的时代背景' },
  { start: 19.166, end: 20.766, text: '不同的镜头分别应用' },
  { start: 20.766, end: 22.166, text: '什么样的画面风格' },
  { start: 22.3, end: 24.133, text: '同时剪辑节奏和声音' },
  { start: 24.133, end: 25.833, text: '设计也会一同定义' },
  { start: 26.1, end: 28.4, text: '跨模态的约束往往能让AI' },
  { start: 28.4, end: 30.633, text: '产出不同于平均水平的内容' },
  { start: 30.733, end: 32.8, text: '在内容不再稀缺的今天' },
  { start: 32.933, end: 35.433, text: '足够多的约束意味着独特性' },
  { start: 35.633, end: 38.2, text: '也能让一条视频脱颖而出' },
];
const SHOW_CAPTIONS = true;

function srnd(n: number) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

const World: React.FC = () => {
  const world = useMemo(() => createWorld(), []);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const t = frame / fps;
    world.update(t);
    const { pos, look } = world.camPose(t);
    camera.position.copy(pos);
    camera.lookAt(look);
  }, [frame, fps, world, camera]);
  return <primitive object={world.scene} />;
};

export const Video: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const held = Math.floor(t * 12);
  const cue = CUES.find((c) => t >= c.start && t < c.end);
  const flicker = 0.028 + srnd(held + 3) * 0.03;
  return (
    <AbsoluteFill style={{ backgroundColor: '#17100b' }}>
      <ThreeCanvas
        width={1920}
        height={1080}
        shadows
        camera={{ fov: 28, near: 0.5, far: 90, position: [4, 5, 13] }}
        gl={{ antialias: true }}
      >
        <World />
      </ThreeCanvas>

      {/* exposure flicker + grain + vignette (handmade post, CSS side) */}
      <AbsoluteFill style={{ backgroundColor: '#ffedc8', opacity: flicker, mixBlendMode: 'overlay', pointerEvents: 'none' }} />
      <AbsoluteFill
        style={{
          opacity: 0.05, pointerEvents: 'none',
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)' opacity='0.9'/%3E%3C/svg%3E")`,
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: 'radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 55%, rgba(10,5,2,0.42) 100%)',
        }}
      />

      {/* caption strip */}
      {SHOW_CAPTIONS && cue ? (
        <div
          style={{
            position: 'absolute', left: 0, right: 0, bottom: 44,
            display: 'flex', justifyContent: 'center', pointerEvents: 'none',
          }}
        >
          <div
            style={{
              backgroundColor: '#f3ead2', color: '#2e2416',
              fontFamily: '"Noto Sans CJK SC","PingFang SC",sans-serif',
              fontSize: 44, fontWeight: 600, letterSpacing: 2,
              padding: '14px 42px', borderRadius: 6,
              boxShadow: '0 6px 24px rgba(0,0,0,0.45)',
              transform: `rotate(${(srnd(held) - 0.5) * 0.6}deg)`,
            }}
          >
            {cue.text}
          </div>
        </div>
      ) : null}

      <Audio src={staticFile('audio.mp3')} />
    </AbsoluteFill>
  );
};
