import { PaperWidth, PrinterConnectionType } from '../types/pos';

export type WifiCheckState = 'idle' | 'checking' | 'connected' | 'unreachable' | 'needs_bridge' | 'unconfigured';

export interface PrinterConnectionConfig {
  type: PrinterConnectionType;
  wifiHost?: string;
  wifiPort?: number;
}

export interface PrinterActionResult {
  ok: boolean;
  message: string;
  deviceName?: string;
}

export interface WifiCheckResult {
  state: WifiCheckState;
  message: string;
  endpoint?: string;
}

export interface AutoDetectResult {
  serialConnected: boolean;
  serialName: string;
  btConnected: boolean;
  btName: string;
  detectedAny: boolean;
  detectedMode: PrinterConnectionType | null;
}

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

type SerialPortLike = {
  open: (opts: { baudRate: number }) => Promise<void>;
  writable?: WritableStream<Uint8Array>;
  close?: () => Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
};

type BtCharacteristicLike = {
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
  writeValue?: (data: Uint8Array) => Promise<void>;
  writeValueWithoutResponse?: (data: Uint8Array) => Promise<void>;
};

type BtDeviceLike = {
  id?: string;
  name?: string;
  gatt?: {
    connected: boolean;
    disconnect: () => void;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<
        Array<{
          getCharacteristics: () => Promise<BtCharacteristicLike[]>;
        }>
      >;
    }>;
  };
  addEventListener?: (ev: string, cb: () => void) => void;
};

let activeSerialPort: SerialPortLike | null = null;
let activeSerialName = '';
let activeBluetoothDevice: BtDeviceLike | null = null;
let activeBluetoothCharacteristic: BtCharacteristicLike | null = null;
let activeBluetoothName = '';

let listenersAttached = false;
const statusListeners = new Set<() => void>();

function emitPrinterStatusChange(): void {
  statusListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Never break sibling subscribers
    }
  });
}

export function subscribePrinterStatusChanges(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function formatSerialName(port: SerialPortLike): string {
  const info = port.getInfo?.();
  return info?.usbVendorId
    ? `USB (${info.usbVendorId.toString(16).toUpperCase()})`
    : 'طابعة USB حرارية';
}

// --- Capability Checks ---

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function isSerialPrinterConnected(): boolean {
  return activeSerialPort !== null && Boolean(activeSerialPort.writable);
}

export function getSerialPrinterName(): string {
  return activeSerialName;
}

export function isBluetoothPrinterConnected(): boolean {
  return Boolean(
    activeBluetoothDevice?.gatt?.connected && activeBluetoothCharacteristic !== null,
  );
}

export function getBluetoothPrinterName(): string {
  return activeBluetoothName;
}

// --- USB (Web Serial) ---

async function openSerialPortInternal(port: SerialPortLike): Promise<boolean> {
  try {
    if (!port.writable) {
      await port.open({ baudRate: 9600 });
    }
  } catch (err) {
    // Already open in this tab is fine; busy/disconnected ports fail gracefully
    if (!(err instanceof Error && err.name === 'InvalidStateError' && port.writable)) {
      return false;
    }
  }
  activeSerialPort = port;
  activeSerialName = formatSerialName(port);
  emitPrinterStatusChange();
  return Boolean(port.writable);
}

export async function connectThermalSerialPrinter(): Promise<PrinterActionResult> {
  if (!isWebSerialSupported()) {
    return {
      ok: false,
      message:
        'متصفحك الحالي لا يدعم ربط كابل USB مباشرة (يفضّل Chrome أو Edge على الكمبيوتر). يمكنك استخدام الطباعة العادية عبر النظام.',
    };
  }

  try {
    const serial = (
      navigator as unknown as {
        serial: { requestPort: () => Promise<SerialPortLike> };
      }
    ).serial;

    const port = await serial.requestPort();
    const opened = await openSerialPortInternal(port);
    if (!opened) {
      return {
        ok: false,
        message: 'تعذر فتح منفذ طابعة USB. تأكد أنها غير مستخدمة من برنامج آخر.',
      };
    }

    return {
      ok: true,
      deviceName: activeSerialName,
      message: 'تم ربط الطابعة الحرارية عبر كابل USB بنجاح — وستتصل تلقائياً في المرات القادمة.',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'NotFoundError') {
      return { ok: false, message: 'لم يتم اختيار أي طابعة USB.' };
    }
    return {
      ok: false,
      message: 'تعذر الاتصال بالطابعة عبر USB. تأكد من توصيل الكابل وتفعيل السماح في المتصفح.',
    };
  }
}

export async function autoDetectSerialPrinter(): Promise<boolean> {
  if (!isWebSerialSupported()) return false;
  if (isSerialPrinterConnected()) return true;

  try {
    const serial = (
      navigator as unknown as {
        serial: { getPorts?: () => Promise<SerialPortLike[]> };
      }
    ).serial;
    if (!serial.getPorts) return false;
    const ports = await serial.getPorts();
    if (!ports.length) return false;

    for (const port of ports) {
      const ok = await openSerialPortInternal(port);
      if (ok) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function disconnectThermalSerialPrinter(): Promise<void> {
  if (activeSerialPort?.close) {
    try {
      await activeSerialPort.close();
    } catch {
      // Ignore close errors on disconnected cables
    }
  }
  activeSerialPort = null;
  activeSerialName = '';
  emitPrinterStatusChange();
}

function buildEscPosPayload(text: string): Uint8Array {
  const encoder = new TextEncoder();
  const initCmd = new Uint8Array([0x1b, 0x40]); // ESC @ Initialize
  const body = encoder.encode(`${text}\n\n\n\n`);
  const cutCmd = new Uint8Array([0x1d, 0x56, 0x00]); // GS V 0 Full cut
  const out = new Uint8Array(initCmd.length + body.length + cutCmd.length);
  out.set(initCmd, 0);
  out.set(body, initCmd.length);
  out.set(cutCmd, initCmd.length + body.length);
  return out;
}

export async function sendEscPosSerial(text: string): Promise<boolean> {
  if (!activeSerialPort?.writable) return false;
  try {
    const writer = activeSerialPort.writable.getWriter();
    await writer.write(buildEscPosPayload(text));
    writer.releaseLock();
    return true;
  } catch {
    return false;
  }
}

// --- Bluetooth (Web Bluetooth GATT) ---

async function attachBluetoothDevice(
  device: BtDeviceLike,
  onDisconnected?: () => void,
): Promise<PrinterActionResult> {
  if (!device || !device.gatt) {
    return { ok: false, message: 'تعذر الوصول إلى جهاز البلوتوث المختار.' };
  }

  try {
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundChar: BtCharacteristicLike | null = null;
    for (const service of services) {
      const chars = await service.getCharacteristics();
      const writable = chars.find(
        (c) => c.properties?.writeWithoutResponse || c.properties?.write,
      );
      if (writable) {
        foundChar = writable;
        break;
      }
    }

    if (!foundChar) {
      device.gatt.disconnect();
      return {
        ok: false,
        message: 'تم العثور على الجهاز لكنه لا يدعم قناة الطباعة الحرارية (BLE ESC/POS).',
      };
    }

    activeBluetoothDevice = device;
    activeBluetoothCharacteristic = foundChar;
    activeBluetoothName = device.name || 'طابعة بلوتوث حرارية';

    device.addEventListener?.('gattserverdisconnected', () => {
      activeBluetoothCharacteristic = null;
      activeBluetoothName = '';
      emitPrinterStatusChange();
      onDisconnected?.();
    });

    emitPrinterStatusChange();
    return {
      ok: true,
      deviceName: activeBluetoothName,
      message: `تم ربط طابعة البلوتوث (${activeBluetoothName}) بنجاح — وستتصل تلقائياً عند فتح الموقع.`,
    };
  } catch {
    return {
      ok: false,
      message: 'تعذر الاتصال بطابعة البلوتوث. تأكد من تشغيل الطابعة واقترابها من الجهاز.',
    };
  }
}

export async function connectThermalBluetoothPrinter(
  onDisconnected?: () => void,
): Promise<PrinterActionResult> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      message:
        'متصفحك الحالي لا يدعم ربط طابعات البلوتوث مباشرة (يعمل على Chrome وAndroid).',
    };
  }

  try {
    const bt = (
      navigator as unknown as {
        bluetooth: {
          requestDevice: (opts: {
            acceptAllDevices: boolean;
            optionalServices: string[];
          }) => Promise<BtDeviceLike>;
        };
      }
    ).bluetooth;

    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_PRINTER_SERVICES,
    });

    return await attachBluetoothDevice(device, onDisconnected);
  } catch (err) {
    if (err instanceof Error && err.name === 'NotFoundError') {
      return { ok: false, message: 'لم يتم اختيار أي طابعة بلوتوث.' };
    }
    return {
      ok: false,
      message: 'تعذر الاتصال بطابعة البلوتوث. تأكد من تشغيل الطابعة واقترابها من الجهاز.',
    };
  }
}

export async function autoDetectBluetoothPrinter(): Promise<boolean> {
  if (!isWebBluetoothSupported()) return false;
  if (isBluetoothPrinterConnected()) return true;

  try {
    const bt = (
      navigator as unknown as {
        bluetooth: { getDevices?: () => Promise<BtDeviceLike[]> };
      }
    ).bluetooth;
    if (!bt.getDevices) return false;

    const devices = await bt.getDevices();
    if (!devices.length) return false;

    for (const device of devices) {
      const res = await attachBluetoothDevice(device);
      if (res.ok) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function disconnectThermalBluetoothPrinter(): Promise<void> {
  try {
    activeBluetoothDevice?.gatt?.disconnect();
  } catch {
    // Ignore disconnect errors
  }
  activeBluetoothDevice = null;
  activeBluetoothCharacteristic = null;
  activeBluetoothName = '';
  emitPrinterStatusChange();
}

export async function sendEscPosBluetooth(text: string): Promise<boolean> {
  if (!isBluetoothPrinterConnected() || !activeBluetoothCharacteristic) return false;
  try {
    const payload = buildEscPosPayload(text);
    const chunkSize = 100;
    for (let i = 0; i < payload.length; i += chunkSize) {
      const chunk = payload.slice(i, i + chunkSize);
      if (
        activeBluetoothCharacteristic.properties?.writeWithoutResponse &&
        activeBluetoothCharacteristic.writeValueWithoutResponse
      ) {
        await activeBluetoothCharacteristic.writeValueWithoutResponse(chunk);
      } else if (activeBluetoothCharacteristic.writeValue) {
        await activeBluetoothCharacteristic.writeValue(chunk);
      } else {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

// --- Unified Automatic Detection & Live Listeners ---

export async function autoDetectPrinters(): Promise<AutoDetectResult> {
  const [serialOk, btOk] = await Promise.all([
    autoDetectSerialPrinter(),
    autoDetectBluetoothPrinter(),
  ]);

  const serialConnected = serialOk && isSerialPrinterConnected();
  const btConnected = btOk && isBluetoothPrinterConnected();
  const detectedMode: PrinterConnectionType | null = serialConnected
    ? 'usb'
    : btConnected
      ? 'bluetooth'
      : null;

  return {
    serialConnected,
    serialName: serialConnected ? activeSerialName : '',
    btConnected,
    btName: btConnected ? activeBluetoothName : '',
    detectedAny: serialConnected || btConnected,
    detectedMode,
  };
}

export function startAutoPrinterDetection(): void {
  if (typeof navigator === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  if (isWebSerialSupported()) {
    const serial = (
      navigator as unknown as {
        serial: EventTarget;
      }
    ).serial;

    serial.addEventListener?.('connect', (ev: Event) => {
      const port = (ev as unknown as { target?: SerialPortLike }).target;
      if (port) {
        void openSerialPortInternal(port);
      } else {
        void autoDetectSerialPrinter();
      }
    });

    serial.addEventListener?.('disconnect', (ev: Event) => {
      const port = (ev as unknown as { target?: SerialPortLike }).target;
      if (!port || port === activeSerialPort) {
        activeSerialPort = null;
        activeSerialName = '';
        emitPrinterStatusChange();
      }
    });
  }

  // Trigger silent auto-reconnect for any previously authorized USB / Bluetooth printers
  void autoDetectPrinters();
}

// --- Wi-Fi / LAN Printer ---

export function normalizeWifiPrinterEndpoint(
  host: string,
  port = 9100,
): { kind: 'empty' | 'http' | 'tcp'; endpoint: string } {
  const clean = (host || '').trim();
  if (!clean) return { kind: 'empty', endpoint: '' };

  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      return { kind: 'http', endpoint: parsed.toString().replace(/\/+$/, '') };
    } catch {
      return { kind: 'empty', endpoint: '' };
    }
  }

  const safePort = Number.isFinite(port) && port > 0 && port <= 65535 ? Math.floor(port) : 9100;
  return { kind: 'tcp', endpoint: `${clean}:${safePort}` };
}

export async function checkWifiPrinterStatus(
  host: string,
  port = 9100,
): Promise<WifiCheckResult> {
  const info = normalizeWifiPrinterEndpoint(host, port);
  if (info.kind === 'empty') {
    return {
      state: 'unconfigured',
      message: 'لا يلزم إدخال IP للطباعة عبر طابعة النظام (AirPrint / Wi-Fi). أدخله فقط إذا كان لديك وسيط HTTP محلي.',
    };
  }

  if (info.kind === 'tcp') {
    return {
      state: 'needs_bridge',
      endpoint: info.endpoint,
      message:
        `تم حفظ عنوان الطابعة (${info.endpoint}). المتصفح لا يفحص منفذ TCP ${port || 9100} مباشرة دون وسيط HTTP محلي، لذا تتم الطباعة عبر طابعة النظام (AirPrint / Wi-Fi).`,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(info.endpoint, {
      method: 'GET',
      signal: controller.signal,
    });
    if (res.ok || res.status < 500) {
      return {
        state: 'connected',
        endpoint: info.endpoint,
        message: 'تم الاتصال بخادم/طابعة الواي فاي بنجاح.',
      };
    }
    return {
      state: 'unreachable',
      endpoint: info.endpoint,
      message: `الرابط استجاب برمز خطأ (${res.status}). تأكد من إعدادات وسيط الطباعة.`,
    };
  } catch {
    return {
      state: 'unreachable',
      endpoint: info.endpoint,
      message:
        'تعذر الوصول إلى عنوان طابعة الواي فاي. تأكد أن الطابعة والجهاز على نفس الشبكة وأن الرابط يدعم المتصفح (HTTPS/CORS).',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function sendEscPosWifi(
  text: string,
  host?: string,
  port = 9100,
): Promise<boolean> {
  const info = normalizeWifiPrinterEndpoint(host || '', port);
  if (info.kind !== 'http') return false;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(info.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: text,
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

// --- Unified ESC/POS Dispatch ---

export async function sendEscPosText(
  text: string,
  config?: PrinterConnectionConfig,
): Promise<boolean> {
  const targetType = config?.type;

  if (targetType === 'bluetooth') {
    if (await sendEscPosBluetooth(text)) return true;
  } else if (targetType === 'wifi') {
    if (await sendEscPosWifi(text, config?.wifiHost, config?.wifiPort)) {
      return true;
    }
  } else if (targetType === 'usb') {
    if (await sendEscPosSerial(text)) return true;
  }

  // Fallback to any actively paired direct device before falling back to browser print
  if (isSerialPrinterConnected() && targetType !== 'usb') {
    if (await sendEscPosSerial(text)) return true;
  }
  if (isBluetoothPrinterConnected() && targetType !== 'bluetooth') {
    if (await sendEscPosBluetooth(text)) return true;
  }
  return false;
}

export function triggerBrowserThermalPrint(paperWidth: PaperWidth): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  document.body.classList.toggle('print-58mm', paperWidth === '58mm');
  // Allow React portal flush before invoking native print dialog
  window.setTimeout(() => {
    try {
      window.print();
    } catch {
      // Sandboxed preview frames may disallow print(); UI preview remains visible.
    }
  }, 120);
}

