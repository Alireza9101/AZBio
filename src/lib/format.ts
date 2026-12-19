const faNumber = new Intl.NumberFormat('fa-IR');

/** عدد را با ارقام فارسی برمی‌گرداند */
export function fa(value: number): string {
  return faNumber.format(value);
}

/** ثانیه را به قالب «دقیقه:ثانیه» فارسی تبدیل می‌کند */
export function faTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${fa(minutes)}:${fa(Number(String(secs).padStart(2, '0')))}`;
}

/** کسر ۰ تا ۱ را به درصد فارسی تبدیل می‌کند */
export function faPercent(fraction: number, digits = 0): string {
  const value = Math.min(100, Math.max(0, fraction * 100));
  return `${faNumber.format(Number(value.toFixed(digits)))}٪`;
}
