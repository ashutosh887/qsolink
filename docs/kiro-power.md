# The QSOLink Kiro power

`powers/` is a Kiro power in the Agent Plugins 1.0.0 format. It lets another Kiro workspace load the QSOLink reply rules and the three MCP tools. The gateway, the site and the tests do not read it.

## Contents

| Path | What it is |
| --- | --- |
| `powers/plugin.json` | Manifest: name `qsolink`, version, MIT licence, keywords that activate the power |
| `powers/skills/on-air-rules/` | Rules for writing a reply: byte budget, callsign, ghost lines, Part 97 reference |
| `powers/skills/dev-workflow/` | How to change the gateway: templates, ghost lines, tests, proof set, specs |
| `powers/mcp.json` | Starts `mcp/noaa.mjs`, `mcp/aprs.mjs` and `mcp/reply.mjs` |

## Install

The install copies `powers/` into `~/.kiro/powers/installed/qsolink`. It does not copy `mcp/` or `src/`, and the MCP servers import `../src/*.ts`. So the servers run only from a checkout of this repository, and `mcp.json` finds it through the `QSOLINK_HOME` environment variable.

```
git clone https://github.com/ashutosh887/qsolink.git
cd qsolink
export QSOLINK_HOME="$PWD"
kiro-cli powers install ./powers
```

Remove it with `kiro-cli powers uninstall qsolink`. Set `APRS_FI_KEY` and `QSOLINK_CALLSIGN` in the environment for the aprs and reply tools. Node 22.18 or newer is required.

## Why `QSOLINK_HOME`

The Agent Plugins specification (section 9) defines `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`. Both point inside the installed copy, and `cwd` may not leave it, so neither can reach a checkout. The specification also says clients must expand no other placeholder. Kiro CLI 3.7 does expand `${QSOLINK_HOME}` in `args`, as the run below shows. That behaviour is Kiro's and not part of the specification, so another Agent Plugins client may leave the text literal.

## What was run (30 Nov 2026, kiro-cli 3.7, macOS)

`~/.kiro/powers/installed.json` before: `{"installedPowers": []}`.

1. `kiro-cli powers install ./powers` (run from `/tmp`) printed `Installed power "qsolink"`. `installed.json` then listed `{"name": "qsolink"}` and `~/.kiro/powers/installed/qsolink/` held `plugin.json`, `mcp.json` and `skills/`. No `mcp/` folder was copied.
2. In an empty directory, `kiro-cli chat --v3 --no-interactive "List the names of every skill and power you have available..."` ended its list with:
   ```
   qsolink (plugin)
   qsolink dev-workflow
   qsolink on-air-rules
   ```
3. With the first version of `mcp.json` (`"args": ["mcp/noaa.mjs"]`), `~/.kiro/logs/<run>/mcp.log` recorded `Failed to connect ... "error":"Connection closed"` for `power-qsolink-noaa`, `power-qsolink-aprs` and `power-qsolink-reply`. The agent reported no tools from them. The relative path was broken.
4. With `"args": ["${QSOLINK_HOME}/mcp/noaa.mjs"]` and `QSOLINK_HOME` set, `mcp.log` recorded `mcp.connect.ok` and `mcp.listTools.ok` for all three servers. The agent listed `plugin::qsolink::tool::aprs::get_position`, `noaa::get_weather`, `reply::send_email`, `reply::send_reply` and `reply::store_message`.
5. `kiro-cli powers uninstall qsolink` printed `Uninstalled power "qsolink"`. `installed.json` was back to `{"installedPowers": []}` and a diff against the saved copy was empty. The empty `~/.kiro/powers/data/qsolink` folder existed before and still does.

## Proven and not proven

Proven: the install command succeeds, the skills load in a headless V3 session, the three servers start from the installed power when `QSOLINK_HOME` names a checkout, and uninstall restores the config.

Not proven:
- No tool was called through the power. The agent listed the tools and did not load a schema or run one.
- Activation by keyword was not tested. The skill list above shows the skills are available, not that a prompt triggers the power.
- The IDE install path (Powers panel, Import power from a folder) was not run.
- Other Agent Plugins clients were not tried.
- `${APRS_FI_KEY}` and the other `${...}` values in the `env` blocks of `mcp.json` were not checked for expansion.
- The `.kiroignore` file at the repository root follows the documented gitignore syntax. A blocked read was not tested.
