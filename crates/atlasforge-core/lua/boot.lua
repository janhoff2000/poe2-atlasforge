-- Boots Path of Building (PoE2) headless inside Atlasforge.
-- Mirrors engine/pob2/src/HeadlessWrapper.lua, minus its interactive bits.
-- The Rust host sets these globals before running this file:
--   __af_src_dir, __af_runtime_lua_dir, __af_user_path,
--   __af_inflate, __af_deflate, __af_get_time
-- and makes the process working directory engine/pob2/src, because PoB loads
-- its modules and data with paths relative to that folder.

package.path = __af_src_dir .. "/?.lua;"
	.. __af_runtime_lua_dir .. "/?.lua;"
	.. __af_runtime_lua_dir .. "/?/init.lua;"
	.. package.path

-- PoB's launcher scripts start with a "#@ SimpleGraphic" line, which stock Lua
-- skips when loading a file. Our loader does the same (turning it into a comment
-- keeps line numbers in error messages right).
function loadfile(path, mode, env)
	local file, err = io.open(path, "rb")
	if not file then
		return nil, err
	end
	local text = file:read("*a")
	file:close()
	if text:sub(1, 1) == "#" then
		text = "--" .. text
	end
	return load(text, "@" .. path, mode, env)
end

function dofile(path)
	return assert(loadfile(path))()
end

-- SimpleGraphic API stubs that ship with PoB (no window, no drawing).
dofile("_SimpleGraphic.def.lua")

-- Replace the stubs the engine actually depends on with real implementations.
Inflate = __af_inflate
Deflate = __af_deflate
GetTime = __af_get_time
GetUserPath = function() return __af_user_path end

-- Command-line arguments, as the standalone luajit sets them. PoB reads arg[1]
-- as a build link to download at startup; we never pass one.
arg = { }

function GetVirtualScreenSize()
	return 1920, 1080
end

__callbackTable__ = { }

function runCallback(name, ...)
	if __callbackTable__[name] then
		return __callbackTable__[name](...)
	elseif __mainObject__ and __mainObject__[name] then
		return __mainObject__[name](__mainObject__, ...)
	end
end

-- PoB's HTTP client is a native module; the engine does not need it.
local baseRequire = require
function require(name)
	if name == "lcurl.safe" then
		return
	end
	return baseRequire(name)
end

dofile("Launch.lua")

-- Use the precomputed mod cache (fast startup), as the desktop app does.
__mainObject__.continuousIntegrationMode = nil

runCallback("OnInit")
runCallback("OnFrame") -- at least one frame is needed for everything to initialise

if __mainObject__.promptMsg then
	error("Path of Building failed to start: " .. tostring(__mainObject__.promptMsg))
end

build = __mainObject__.main.modes["BUILD"]

function newBuild()
	if GlobalCache and GlobalCache.cachedData then
		wipeGlobalCache()
	end
	__mainObject__.main:SetMode("BUILD", false, "New build")
	runCallback("OnFrame")
	build = __mainObject__.main.modes["BUILD"]
end

function loadBuildFromXML(xmlText, name)
	if GlobalCache and GlobalCache.cachedData then
		wipeGlobalCache()
	end
	__mainObject__.main:SetMode("BUILD", false, name or "", xmlText)
	runCallback("OnFrame")
	build = __mainObject__.main.modes["BUILD"]
end
