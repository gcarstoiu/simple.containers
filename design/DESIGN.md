# Simple Containers — design notes

What the page does and the rules it keeps. The look is Simple Folders'
(its design/design-tokens.json); this file is about behaviour.

## Layout

Header card, then a section index on the left and the chosen section on the
right, then a footer that stays in view.

- **Header**: the container's icon (Unraid's cached icon, else a letter tile),
  "Docker › Update container" or "Add container", the name, the image;
  Project page, Support and Read me when the template has them (http(s) only);
  Basic | Advanced; *Unraid's page*.
- **Index**: works as tabs; the page shows one section at a time and opens
  on Container. Each section has a count of entries, and a red dot when a
  field in it needs fixing; Apply with a problem opens its section. Arrow
  keys, Home and End move between sections. It stays in view below Unraid's
  menu bar (which sticks to the top on wide screens); on a phone (≤ 760 px)
  it is a row at the top that slides to keep the current section in view.
- **Sections**: Container, Overview, Requirements (only when the template has
  some, or in authoring mode), Network, Paths, Ports, Variables, Devices,
  Labels, Resources and security.
- **Sticking**: Unraid's `.content` scrolls sideways (overflow-x: auto), so
  nothing inside it can stick; on this page its scrolling wrappers clip
  instead. Scroll padding keeps what the browser scrolls to clear of the
  menu, the index and the footer.
- **Lists**: tapping the button that opened a list closes it again.
- **Footer**: what Apply does, or that there are changes not applied yet, or
  how many fields need fixing; Done, Apply, and Save template in Unraid's
  template authoring mode.

## Basic and Advanced

As on Unraid's page, Advanced first, remembered per browser.

Basic leaves out the Registry URL, Icon URL, WebUI, capabilities, CPU
pinning, memory limit, extra parameters, post arguments, editing the template
text, and the entries a template marks Advanced (said in the section: "3 more
variables in Advanced view"). Entries marked *Hide Buttons* show Edit and
Remove only in Advanced, as Unraid does.

## Network

Mirrors Unraid's showSubnet(): Fixed IP only on custom networks; Fixed MAC on
bridge and custom networks; Container network only for "Container"; Tailscale
off and disabled for host and container networks. The network list gives each
type a line saying what it means; custom networks show their subnet, VLAN or
WireGuard.

Ports are mapped through the server only on Docker bridge networks. On a
custom network the dialog shows one port field and the row says the container
answers on its own address; on host networking the app uses the port on the
server directly.

Tailscale's rows are Unraid's own, moved into the Network section (still inside
Unraid's form) and run by Unraid's showTailscale().

## Entries

One row each: name, tags (container path and access, container port and
protocol, key; Required), the value, then Browse (paths), Choose (devices),
Edit, Remove. A variable whose default holds choices separated by | gets a
list instead of a field; a masked one a password field with an eye.

Add and Edit open the same dialog; Edit adds Remove. Remove from the row is
immediate, like Unraid's; nothing is saved before Apply.

- Path: on the server (folder browser), in the container, Read/write or Read
  only, and sharing of later mounts (Private, Slave, Shared).
- Port: on the server → in the container, TCP or UDP, and a live line saying
  whether another container already takes the port (from Unraid's Allocations).
  Without authoring mode the container port of a template's port cannot be
  changed, as in Unraid.
- Variable: key, default, value, hide the value.
- Label: key, value, default.
- Device: the path, or one from the server's devices (USB serial with names
  from /dev/serial/by-id, graphics, tunnel, FUSE, KVM, sound), or browse /dev.
- Template options, folded: Show in (both views or Advanced only), Required,
  Edit and Remove buttons, and the default value of a path or port.

## Resources and security

- Privileged, with a warning while on.
- Capabilities as chips. The picker lists all 41 with a line each: often
  needed first, Docker's own defaults ticked (unticking adds --cap-drop). Saved
  as --cap-add/--cap-drop at the end of the extra parameters; the rest of the
  extra parameters is left exactly as typed, and untouched entirely when the
  capabilities did not change.
- CPU pinning: a tile per core with its threads, read from Unraid's own boxes
  (so any core count and layout); a core's name picks both threads.
- Memory limit, when the Unraid release has the field.

## Saving

Apply checks the fields first (name pattern, image, MAC, memory, required
entries, port numbers, a container to share the network with) and says what
is wrong where it is wrong. Then it writes everything into Unraid's own fields:
the contXxx inputs, the CPU boxes prepareConfig() reads, and one set of
confXxx[] hidden inputs per entry in place of the ones Unraid drew. Then it
submits Unraid's form, so postToXML() and xmlToCommand() run as always. If a
field of Unraid's own still refuses the value, the footer names it.

Done asks first when there are changes; leaving the page with changes gets the
browser's own warning.

## Add container

A template list with search: Blank container, your templates (with Delete),
the default ones. Picking or deleting goes through Unraid's own template forms.

## Not taken over

The page Apply returns (Unraid's progress log), and Unraid's page when chosen
with *Unraid's page* (its title bar then offers *Simple view*). If the plugin
cannot draw within 8 seconds, Unraid's page is shown.
