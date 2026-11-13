// 박물관 여섯 곳의 상징 무늬. 단순한 선으로 직접 그린다 (간판, 로비, 지도에서 함께 쓴다).
import type { MuseumId } from '../data/museums';

/** 지도와 안내판에서 박물관을 구분하는 색 */
export const MUSEUM_TINT: Record<MuseumId, string> = { cosmos: '#7fc4ff', natura: '#a3c47c', atelier: '#ece6d8', archive: '#cdb48c', heritage: '#dd8f63', salon: '#d9b56a' };

/** (0,0)–(size,size) 안에 무늬를 그린다 */
export function drawEmblem(ctx: CanvasRenderingContext2D, id: MuseumId, size: number, color: string) {
  const u = size / 100;
  ctx.save();
  ctx.scale(u, u);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (id === 'cosmos') {
    ctx.arc(50, 50, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(50, 50, 42, 15, -0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(84, 28, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'natura') {
    ctx.moveTo(50, 90);
    ctx.bezierCurveTo(8, 62, 22, 22, 50, 10);
    ctx.bezierCurveTo(78, 22, 92, 62, 50, 90);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(50, 90);
    ctx.lineTo(50, 30);
    ctx.moveTo(50, 62);
    ctx.lineTo(34, 48);
    ctx.moveTo(50, 50);
    ctx.lineTo(66, 36);
    ctx.stroke();
  } else if (id === 'atelier') {
    ctx.strokeRect(14, 14, 72, 72);
    ctx.fillRect(40, 40, 46, 46);
  } else if (id === 'salon') {
    // 액자 안의 언덕과 해: 글자도 실제 기관의 표식도 아니다.
    ctx.strokeRect(12, 20, 76, 60);
    ctx.beginPath();
    ctx.moveTo(22, 68);
    ctx.quadraticCurveTo(40, 40, 56, 60);
    ctx.quadraticCurveTo(66, 48, 78, 68);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(68, 36, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'archive') {
    ctx.moveTo(10, 36);
    ctx.lineTo(50, 12);
    ctx.lineTo(90, 36);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    for (const x of [24, 50, 76]) {
      ctx.moveTo(x, 46);
      ctx.lineTo(x, 78);
    }
    ctx.moveTo(10, 88);
    ctx.lineTo(90, 88);
    ctx.stroke();
  } else {
    ctx.moveTo(6, 44);
    ctx.quadraticCurveTo(50, 30, 94, 44);
    ctx.moveTo(18, 34);
    ctx.quadraticCurveTo(50, 8, 82, 34);
    ctx.stroke();
    ctx.beginPath();
    for (const x of [26, 74]) {
      ctx.moveTo(x, 46);
      ctx.lineTo(x, 80);
    }
    ctx.moveTo(12, 88);
    ctx.lineTo(88, 88);
    ctx.stroke();
  }
  ctx.restore();
}
