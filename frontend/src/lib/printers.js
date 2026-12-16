/**
 * Direct thermal printing from the browser. These APIs need Chrome or Edge on
 * https:// or http://localhost. The browser asks the user to pick the device.
 */
async function send(data, size, write) {
  for (let i = 0; i < data.length; i += size) await write(data.slice(i, i + size));
}

async function usb(data) {
  const known = await navigator.usb.getDevices();
  const device = known[0] ?? await navigator.usb.requestDevice({ filters: [] });
  await device.open();
  try {
    if (!device.configuration) await device.selectConfiguration(1);
    for (const iface of device.configuration.interfaces) {
      const out = iface.alternate.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
      if (!out) continue;
      await device.claimInterface(iface.interfaceNumber);
      await send(data, 4096, (chunk) => device.transferOut(out.endpointNumber, chunk));
      return;
    }
    throw new Error('This USB device has no printer output. Choose the thermal printer.');
  } finally {
    await device.close();
  }
}

// Covers USB-to-serial printers and classic Bluetooth printers paired as a COM port.
async function serial(data) {
  const [known] = await navigator.serial.getPorts();
  const port = known ?? await navigator.serial.requestPort();
  await port.open({ baudRate: 9600 });
  const writer = port.writable.getWriter();
  try {
    await writer.write(data);
  } finally {
    writer.releaseLock();
    await port.close();
  }
}

// Bluetooth Low Energy printers only.
const BLE_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];
let bleDevice;
async function bluetooth(data) {
  bleDevice ??= await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
  try {
    const server = await bleDevice.gatt.connect();
    for (const service of await server.getPrimaryServices()) {
      const target = (await service.getCharacteristics()).find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (!target) continue;
      await send(data, 180, (chunk) => (target.properties.write
        ? target.writeValueWithResponse(chunk)
        : target.writeValueWithoutResponse(chunk)));
      return;
    }
    throw new Error('This Bluetooth device does not accept print data.');
  } catch (err) {
    bleDevice = undefined;
    throw err;
  } finally {
    bleDevice?.gatt.disconnect();
  }
}

export const PRINTERS = [
  { id: 'usb', label: 'USB thermal', supported: () => !!navigator.usb, print: usb },
  { id: 'serial', label: 'Serial / paired Bluetooth', supported: () => !!navigator.serial, print: serial },
  { id: 'bluetooth', label: 'Bluetooth LE', supported: () => !!navigator.bluetooth, print: bluetooth },
];
