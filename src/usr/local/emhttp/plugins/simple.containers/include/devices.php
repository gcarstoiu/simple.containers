<?PHP
/* simple.containers - the devices a container is commonly given, for the
 * device picker. Read-only: names under /dev, nothing else.
 * Copyright (C) 2026  gcarstoiu
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2, as published
 * by the Free Software Foundation.
 */
// The harness points this at its fixture tree; on a server it is unset.
$root = rtrim((string)getenv('SIMPLE_CONTAINERS_DEV_ROOT'), '/');
$out  = [];

function sc_dev(&$out, $root, $group, $path, $name) {
  $out[] = ['group' => $group, 'path' => substr($path, strlen($root)), 'name' => $name];
}

/* "usb-ITead_Sonoff_Zigbee_3.0_USB_Dongle_Plus_e8b2…-if00-port0" -> "ITead Sonoff Zigbee 3.0 USB Dongle Plus e8b2…" */
function sc_dev_name($id) {
  $n = preg_replace(['/^(usb|pci|platform)-/', '/-if\d+(-port\d+)?$/', '/-port\d+$/'], '', $id);
  return trim(str_replace('_', ' ', $n)) ?: $id;
}

foreach (glob("$root/dev/serial/by-id/*") ?: [] as $p) sc_dev($out, $root, 'serial', $p, sc_dev_name(basename($p)));
foreach (array_merge(glob("$root/dev/ttyUSB*") ?: [], glob("$root/dev/ttyACM*") ?: []) as $p) sc_dev($out, $root, 'serial', $p, 'Serial port '.basename($p));

if (is_dir("$root/dev/dri")) {
  sc_dev($out, $root, 'graphics', "$root/dev/dri", 'All graphics devices');
  foreach (glob("$root/dev/dri/renderD*") ?: [] as $p) sc_dev($out, $root, 'graphics', $p, 'Render node, for video transcoding');
  foreach (glob("$root/dev/dri/card*") ?: [] as $p) sc_dev($out, $root, 'graphics', $p, 'Graphics card '.substr(basename($p), 4));
}
foreach (glob("$root/dev/nvidia*") ?: [] as $p) if (!is_dir($p)) sc_dev($out, $root, 'graphics', $p, 'NVIDIA '.substr(basename($p), 6));

if (is_dir("$root/dev/bus/usb")) sc_dev($out, $root, 'usb', "$root/dev/bus/usb", 'All USB devices');

$other = ['/dev/net/tun' => 'Network tunnel, for VPNs', '/dev/fuse' => 'FUSE, for mounting file systems', '/dev/kvm' => 'KVM, for virtual machines', '/dev/snd' => 'Sound devices'];
foreach ($other as $p => $name) if (file_exists("$root$p")) sc_dev($out, $root, 'other', "$root$p", $name);

header('Content-Type: application/json');
header('Cache-Control: no-store');
echo json_encode($out);
