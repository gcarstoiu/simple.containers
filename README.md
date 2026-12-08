# Simple Containers

A friendlier **Add Container** and **Update Container** page for Unraid, in
[Simple Folders](https://github.com/gcarstoiu/simple.folders)' style.

![The Container section of a container's page, with the section index at the side and the Apply bar below](docs/screenshot-container.png)

- The settings in sections, one at a time, picked from an index that stays
  in view (a row at the top on a phone).
- Each path, port, variable, device and label in a row of its own, with a
  dialog to add or edit it: a folder browser for paths, a list of the
  server's devices, TCP or UDP, a hidden value for passwords.
- Capabilities picked from a list that says what each allows, instead of
  typed as `--cap-add`; dropping one Docker grants by default works too.
- CPU pinning by core, both threads side by side.
- Network types that say what they mean; a port another container already
  takes is flagged as you type it.
- The template's overview and requirements in sections of their own, long
  descriptions folded away.
- Basic and Advanced views as on Unraid's page, Advanced first.
- Light and dark themes, and a phone layout.

![The capabilities list open, each capability with a line on what it allows](docs/screenshot-capabilities.png)

<img src="docs/screenshot-phone.png" width="300" alt="The page on a phone, with the section index in a row at the top">

## Install

Plugins → Install Plugin, and paste:

```
https://raw.githubusercontent.com/gcarstoiu/simple.containers/main/simple.containers.plg
```

Then open a container's Edit page, or Add Container, on the Docker tab.

## How it works

Unraid's two pages have no place for plugins, so the plugin uses a page with
`Menu="Buttons"`, which Unraid runs in the head of every page. On those two
pages only it draws its own page and keeps Unraid's form, hidden, as the thing
that is saved: Apply writes the values into Unraid's own fields and submits
Unraid's own form, so Unraid's code still writes the template and creates the
container.

No core file is changed and nothing is stored. *Unraid's page* in the header
switches back for this browser; removing the plugin brings it back for good.
If the plugin cannot draw the page, Unraid's page is shown.

Unraid 7.2 or later.

## Development

The harness renders Unraid's real page (its CreateDocker.php and helpers,
downloaded per release) with only Docker stubbed, and runs the plugin on it.

```
./harness/fetch-unraid.sh 7.3.2          # also 7.2.0, master
./harness/serve.sh                       # http://localhost:8090/
./harness/test/run.sh                    # UI tests on every release
./pkg_build.sh                           # archive/simple.containers-<version>.txz
```

The tests check, among the rest, that Apply with no changes saves the same
template XML and docker command as Unraid's own page.

The Community Applications entry is `templates/simple.containers.xml` in the
[Simple Folders](https://github.com/gcarstoiu/simple.folders) repository.

## License

GPL-2.0, as Unraid's webGUI.
