import { describe, expect, it } from 'vitest';
import { distanceKm, headingFrom, isAligned, qiblaBearing, QIBLA_TOLERANCE, roseRotation, shortestTurn } from '../qibla';

const near = (a: number, b: number, tol = 0.5) => Math.abs(shortestTurn(a, b)) <= tol;

describe('qibla bearing', () => {
  // الأرقام دي منشورة ومتأكد منها: القاهرة ١٣٦، لندن ١١٩، نيويورك ٥٨.٥
  it('points south-east from Cairo', () => {
    expect(near(qiblaBearing(30.0444, 31.2357), 136.1)).toBe(true);
  });

  it('matches published bearings for other cities', () => {
    expect(near(qiblaBearing(51.5074, -0.1278), 119.0)).toBe(true);
    expect(near(qiblaBearing(40.7128, -74.006), 58.5)).toBe(true);
    expect(near(qiblaBearing(-6.2088, 106.8456), 295.2)).toBe(true);
    expect(near(qiblaBearing(41.0082, 28.9784), 151.6)).toBe(true);
  });

  it('is zero at the Kaaba itself', () => {
    expect(qiblaBearing(21.4225, 39.8262)).toBeCloseTo(0, 1);
    expect(distanceKm(21.4225, 39.8262)).toBeLessThan(0.5);
  });

  it('measures the distance to the Kaaba', () => {
    expect(Math.round(distanceKm(30.0444, 31.2357))).toBe(1287);
  });
});

describe('turning', () => {
  it('takes the short way round', () => {
    expect(shortestTurn(350, 10)).toBe(20);
    expect(shortestTurn(10, 350)).toBe(-20);
    expect(shortestTurn(0, 180)).toBe(180);
    expect(shortestTurn(0, 190)).toBe(-170);
  });

  it('counts as aligned inside the tolerance only', () => {
    expect(isAligned(136, 136)).toBe(true);
    expect(isAligned(140, 136)).toBe(true);
    expect(isAligned(136 + QIBLA_TOLERANCE + 0.5, 136)).toBe(false);
    expect(isAligned(359, 2)).toBe(true); // ٣ درجات بس
    expect(isAligned(359, 10)).toBe(false);
  });

  it('rotates the rose against the heading', () => {
    expect(roseRotation(0)).toBe(-0);
    expect(roseRotation(90)).toBe(-90);
  });
});

describe('reading the device heading', () => {
  it('prefers the iPhone compass heading', () => {
    expect(headingFrom({ webkitCompassHeading: 42 })).toBe(42);
    expect(headingFrom({ webkitCompassHeading: -10 })).toBe(350);
  });

  it('falls back to an absolute alpha', () => {
    expect(headingFrom({ absolute: true, alpha: 90 })).toBe(270);
    expect(headingFrom({ absolute: true, alpha: 0 })).toBe(0);
  });

  it('gives nothing from a relative sensor', () => {
    expect(headingFrom({ absolute: false, alpha: 90 })).toBeNull();
    expect(headingFrom({})).toBeNull();
  });
});
