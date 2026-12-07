import math, struct, zlib

def png(path, size):
    cx, cy = size*0.5, size*0.66
    # radii bands for signal arcs + base dot
    bands = [(0.30, 0.325), (0.42, 0.445), (0.545, 0.57)]
    dot_r = size*0.052
    dot_y = size*0.79
    px = bytearray()
    for y in range(size):
        px.append(0)
        for x in range(size):
            u, v = x/size, y/size
            # background: subtle vertical + radial green glow
            r = 5 + int(10*(1-v)) + int(8*math.exp(-(((u-0.5)**2+(v-0.22)**2)/0.09)))
            g = 7 + int(16*(1-v)) + int(34*math.exp(-(((u-0.5)**2+(v-0.22)**2)/0.09)))
            b = 11 + int(20*(1-v)) + int(26*math.exp(-(((u-0.5)**2+(v-0.22)**2)/0.09)))
            # arcs
            dx, dy = x-cx, y-cy
            d = math.hypot(dx, dy)/size
            ang = math.degrees(math.atan2(dy, dx))
            inband = any(lo <= d <= hi for lo, hi in bands) and -165 <= ang <= -15
            # dot
            incircle = math.hypot(x-cx, y-dot_y) <= dot_r
            if inband or incircle:
                # glow + gradient from mint to teal
                t = max(0.0, min(1.0, (x/size)*0.4 + (1-y/size)*0.6))
                r = int(55 + 10*t); g = int(224 - 32*t); b = int(162 + 12*t)
                # soft edge
                px += bytes((r, g, b, 255))
            else:
                px += bytes((min(r,255), min(g,255), min(b,255), 255))
    raw = zlib.compress(bytes(px), 9)
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)))
        f.write(chunk(b'IDAT', raw))
        f.write(chunk(b'IEND', b''))

for s in (192, 512):
    png(f'assets/icon-{s}.png', s)
print('icons done')
