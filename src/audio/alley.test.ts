import { describe, expect, it } from 'vitest';
import { alleyLevel, alleyPan } from './alley';

/** (dx, dz) 쪽을 보는 yaw. 앞은 (−sin yaw, −cos yaw) 다. */
const yawToward = (dx: number, dz: number) => Math.atan2(-dx, -dz);

describe('골목 음악의 크기와 방향', () => {
  it('가까울수록 크고 60m 밖에서는 들리지 않는다', () => {
    expect(alleyLevel(2)).toBe(1);
    expect(alleyLevel(10)).toBeGreaterThan(alleyLevel(30));
    expect(alleyLevel(45)).toBeGreaterThan(0); // 큰길 A 의 동쪽 끝에서 희미하게
    expect(alleyLevel(45)).toBeLessThan(0.12);
    expect(alleyLevel(61)).toBe(0);
  });

  it('멀어질수록 끊김 없이 작아진다', () => {
    for (let d = 0; d < 70; d += 0.5) expect(alleyLevel(d + 0.5), `${d}`).toBeLessThanOrEqual(alleyLevel(d));
    expect(alleyLevel(3.01)).toBeGreaterThan(0.97);
    expect(alleyLevel(59.9)).toBeLessThan(0.01);
  });

  it('음악이 오른쪽에 있으면 오른쪽에서 들린다', () => {
    expect(alleyPan({ x: 71, z: 0, yaw: yawToward(-1, 0) }, { x: 71, z: -44 })).toBeGreaterThan(0.5);
  });

  it('왼쪽에 있으면 왼쪽에서, 앞이나 뒤에 있으면 가운데에서 들린다', () => {
    expect(alleyPan({ x: 71, z: 0, yaw: yawToward(1, 0) }, { x: 71, z: -44 })).toBeLessThan(-0.5);
    expect(alleyPan({ x: 71, z: 0, yaw: yawToward(0, -1) }, { x: 71, z: -44 })).toBeCloseTo(0);
    expect(alleyPan({ x: 71, z: 0, yaw: yawToward(0, 1) }, { x: 71, z: -44 })).toBeCloseTo(0);
  });

  it('악기 바로 곁에서는 한쪽으로 쏠리지 않는다', () => {
    expect(Math.abs(alleyPan({ x: 71, z: -43.8, yaw: yawToward(1, 0) }, { x: 71, z: -44 }))).toBeLessThan(0.3);
    expect(alleyPan({ x: 71, z: -44, yaw: 0 }, { x: 71, z: -44 })).toBe(0);
  });
});
