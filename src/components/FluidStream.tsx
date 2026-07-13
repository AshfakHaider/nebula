import { useRef, useEffect } from 'react';

const VERT = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform float u_time;
  uniform vec2 u_res;
  uniform float u_speed;
  uniform float u_detail;
  uniform float u_scrollOffset;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m;
    m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float sum = 0.0;
    float amp = 1.0;
    float freq = 1.0;
    for (int i = 0; i < 5; i++) {
      sum += amp * snoise(p * freq);
      freq *= 2.0;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res;
    float aspect = u_res.x / u_res.y;
    vec2 tUv = vec2(uv.x * aspect, uv.y);
    float time = u_time * u_speed + u_scrollOffset;
    vec2 q = vec2(0.);
    q.x = fbm(tUv + vec2(time * 0.05, time * 0.08));
    q.y = fbm(tUv + vec2(1.0));
    vec2 r = vec2(0.);
    r.x = fbm(tUv + 1.0*q + vec2(1.7,9.2)+ 0.15*time);
    r.y = fbm(tUv + 1.0*q + vec2(8.3,2.8)+ 0.126*time);
    float f = fbm(tUv + r);
    vec3 colorLow = vec3(0.04, 0.04, 0.06);
    vec3 colorMid = vec3(0.12, 0.08, 0.16);
    vec3 colorHigh = vec3(0.15, 0.15, 0.2);
    vec3 color = mix(colorLow, colorMid, clamp(f*f*2.0, 0.0, 1.0));
    color = mix(color, colorHigh, clamp(length(q), 0.0, 1.0));
    color += vec3(0.75, 1.0, 0.0) * pow(f, 8.0) * 0.8;
    gl_FragColor = vec4(color, 1.0);
  }
`;

interface FluidStreamProps {
  speed?: number;
  detail?: number;
}

export default function FluidStream({ speed = 0.3, detail = 5.0 }: FluidStreamProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollOffset = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;

    function compileShader(src: string, type: number) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, src);
      gl!.compileShader(shader);
      return shader;
    }

    const vs = compileShader(VERT, gl.VERTEX_SHADER);
    const fs = compileShader(FRAGMENT_SHADER, gl.FRAGMENT_SHADER);

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'u_time');
    const uRes = gl.getUniformLocation(program, 'u_res');
    const uSpeed = gl.getUniformLocation(program, 'u_speed');
    const uDetail = gl.getUniformLocation(program, 'u_detail');
    const uScrollOffset = gl.getUniformLocation(program, 'u_scrollOffset');

    const resize = () => {
      canvas!.width = canvas!.clientWidth * window.devicePixelRatio;
      canvas!.height = canvas!.clientHeight * window.devicePixelRatio;
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
    };

    window.addEventListener('resize', resize);
    resize();

    let rafId: number;
    const render = (t: number) => {
      gl!.uniform1f(uTime, t * 0.001);
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uSpeed, speed);
      gl!.uniform1f(uDetail, detail);
      gl!.uniform1f(uScrollOffset, scrollOffset.current);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    const onScroll = () => {
      scrollOffset.current = window.scrollY * 0.002;
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(rafId);
    };
  }, [speed, detail]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
      }}
    />
  );
}
