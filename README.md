# Porsche RC

Drive the [LEGO Technic Porsche GT4 e-Performance (42176)](https://www.lego.com/product/porsche-gt4-e-performance-race-car-42176) from a web browser, with a keyboard, mouse or touchscreen.

A small Node.js server talks to the car's Technic Move Hub over Bluetooth and serves a page with the controls. The page also shows battery, signal, delay, tilt, G-force, crashes and the hub's own warnings.

## Requirements

- The car, with a charged battery
- A computer with Bluetooth
- [Node.js](https://nodejs.org) 20.12 or newer

These instructions are for macOS. The Bluetooth library, [noble](https://github.com/stoprocent/noble), also supports Linux and Windows, but needs extra setup there; see its README.

## Getting started

```sh
npm install
npm start
```

1. Open <http://localhost:3000>.
2. Press the button on the hub to switch the car on.
3. Wait for the page to say **ready**. The steering moves by itself while it calibrates.

The first time, macOS may ask to let your terminal use Bluetooth and to pair with the hub. Allow both.

Press Ctrl+C in the terminal to quit. This stops the car first.

## Driving

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Drive and steer | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrow keys | Drag on the pad |
| Brake | Hold <kbd>Space</kbd> | Hold **Brake** |
| Lights on or off | <kbd>L</kbd> | **Lights** |

- **Max speed** starts at 50%. Use the slider to change it.
- **Set level** makes the car's current position count as level, and restarts the G-force peak and crash count.
- A jolt of 1.5 G or more counts as a crash.

Only one page drives at a time. Any other open page shows the readings and a **Take control** button. The car stops at every handover.

The car also stops when the page loses focus, closes, or goes quiet for 0.7 seconds. That depends on the server: the hub keeps following the last command it received, so quit with Ctrl+C instead of killing the process.

## Settings

Copy `.env.example` to `.env`, change what you need and restart the server.

| Setting | Default | Meaning |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Who can open the page. `127.0.0.1` is this computer only, `0.0.0.0` is every device on the network. |
| `PORT` | `3000` | The port of the page. |
| `DEBUG` | `0` | `1` logs every Bluetooth message. `npm run debug` does the same for one run. |

Variables set on the command line win over the file, for example `PORT=8080 npm start`.

### Driving from a phone

1. Set `HOST=0.0.0.0` and restart the server.
2. Find the computer's address with `ipconfig getifaddr en0`.
3. On a phone on the same Wi-Fi, open `http://<address>:3000`.

There is no password, so anyone on that network can drive the car. Only do this on a network you trust.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| The page stays on "looking for the hub" | Press the button on the hub and move the car closer to the computer. |
| The terminal says the Bluetooth adapter state is not "poweredOn" | Turn Bluetooth on, allow your terminal app under System Settings > Privacy & Security > Bluetooth, then restart the terminal. |
| "car not responding, reconnecting" | Wait. The hub sometimes wakes up only halfway after a reconnect, and the server retries after 5 and then 10 seconds. |
| "car not responding: switch it off and on" | The retries did not help. Switch the hub off and on. |
| Tilt shows "–" | Tilt the car a little. The sensor may report nothing until it moves. |

## Development

```
browser  <-- WebSocket -->  Node.js server  <-- Bluetooth LE -->  Technic Move Hub
```

| Folder | Contents |
| --- | --- |
| `public/` | The web page: plain HTML, CSS and JavaScript modules, no build step |
| `src/web/` | Serves the page and decides which open page may drive |
| `src/car/` | The car: connection, controls, readings, motion and crash detection |
| `src/lego/` | The Bluetooth connection and the [LEGO Wireless Protocol 3](https://lego.github.io/lego-ble-wireless-protocol-docs/) messages |
| `tests/` | Unit tests, and tests of the whole app against a simulated hub |

### Tests

```sh
npm test
```

The tests need neither the car nor Bluetooth. The ones for the web page run in a headless Google Chrome and are skipped if it is not found; set `CHROME_PATH` if yours is in an unusual place.

### Hub quirks

Worth knowing before you change the Bluetooth code:

- Asking for the battery voltage property (`0x18`) makes the hub disconnect. The voltage comes from a sensor port instead.
- After a quick reconnect the hub can accept commands without acting on them. The server detects this by the accelerometer staying silent.
- The scale the hub reports for its accelerometer is wrong. The raw values are plain mG.

## License

[MIT](LICENSE)

LEGO and Porsche are trademarks of their owners, who are not involved in this project.
