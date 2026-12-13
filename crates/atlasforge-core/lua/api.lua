-- Atlasforge API layer: the only functions the Rust core calls.
-- All knowledge of Path of Building internals lives here, so when upstream
-- refactors something, this is the one file to fix.

local function stripColors(s)
	return (tostring(s):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""))
end

local function isFinite(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function requireCalculated()
	if not (build and build.calcsTab and build.calcsTab.mainOutput) then
		error("no calculated build is loaded")
	end
end

function af_new_build()
	newBuild()
	requireCalculated()
	-- Only PassiveSpec:Load starts the undo history, so in PoB the first change to a new
	-- build's tree can't be undone.
	build.spec:ResetUndo()
end

function af_load_xml(xmlText, name)
	loadBuildFromXML(xmlText, name or "Imported build")
	requireCalculated()
end

-- Forces a full recalculation, as PoB does after any change.
function af_recalc()
	requireCalculated()
	build.buildFlag = true
	runCallback("OnFrame")
end

function af_stats()
	requireCalculated()
	local output = build.calcsTab.mainOutput
	local player = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player
	local mainSkill = player and player.mainSkill
	local skillFlags = mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.statSet
		and mainSkill.activeEffect.statSet.skillFlags or { }

	local result = { character = { }, display = { }, output = { } }

	result.character.level = build.characterLevel
	if build.spec then
		result.character.class_name = build.spec.curClassName
		local ascendancy = build.spec.curAscendClassName
		if ascendancy and ascendancy ~= "None" then
			result.character.ascendancy = ascendancy
		end
	end
	if mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.grantedEffect then
		result.character.main_skill = mainSkill.activeEffect.grantedEffect.name
	end

	-- The sidebar stats, using the same visibility rules as PoB's sidebar.
	local seen = { }
	local group = 0
	for _, stat in ipairs(build.displayStats or { }) do
		local flagOk = (not stat.flag or skillFlags[stat.flag]) and not (stat.notFlag and skillFlags[stat.notFlag])
		if next(stat) == nil then
			-- An empty entry is PoB's separator between stat groups.
			group = group + 1
		elseif stat.stat and not stat.hideStat and flagOk then
			local key = stat.stat .. (stat.childStat or "")
			local value = output[stat.stat]
			if stat.childStat and type(value) == "table" then
				value = value[stat.childStat]
			end
			if isFinite(value) and not seen[key] then
				local visible
				if stat.condFunc then
					local ok, res = pcall(stat.condFunc, value, output)
					visible = ok and res
				else
					visible = value ~= 0
				end
				if visible then
					seen[key] = true
					table.insert(result.display, {
						key = key,
						label = stripColors(stat.label or stat.stat),
						value = value,
						fmt = stat.fmt,
						-- How PoB scales the raw value for display (the value itself stays raw).
						scale = (stat.pc and "percent") or (stat.mod and "modifier") or nil,
						group = group,
						-- PoB's game colour for the label (life red, fire orange...), as #RRGGBB.
						color = stat.color and stat.color:match("^%^x(%x%x%x%x%x%x)$")
							and ("#" .. stat.color:sub(3)) or nil,
					})
				end
			end
		end
	end

	-- Every numeric top-level output value, for reference tests and the MCP server.
	for key, value in pairs(output) do
		if type(key) == "string" and isFinite(value) then
			result.output[key] = value
		end
	end

	return result
end

local function nodeIds(list)
	local ids = { }
	for _, id in ipairs(list or { }) do
		table.insert(ids, id)
	end
	return ids
end

-- The header artwork PassiveTreeView:AddNodeName picks for a node's tooltip, as PoB's
-- Tooltip names it (NOTABLE, ASCENDANCY, ORACLE_KEYSTONE, ...).
local function tooltipHeader(node)
	local header = ({ Normal = "PASSIVE", Notable = "NOTABLE", Socket = "JEWEL", Keystone = "KEYSTONE" })[node.type] or "UNKNOWN"
	if (node.type == "Notable" or node.type == "Normal") and node.ascendancyName then
		header = "ASCENDANCY"
	end
	if node.unlockConstraint and node.unlockConstraint.ascendancy then
		header = "ORACLE_" .. header
	end
	return header
end

-- A node as PassiveTreeView draws it: an icon (greyed until allocated), a frame per state and
-- a glow behind it. Sizes are half extents in tree units, as PoB's DrawAsset uses them.
local function treeNode(tree, id, node)
	local target = node.targetSize or { }
	local stats, reminder = { }, { }
	for _, line in ipairs(node.sd or { }) do
		table.insert(stats, stripColors(line))
	end
	for _, line in ipairs(node.reminderText or { }) do
		table.insert(reminder, stripColors(line))
	end
	local entry = {
		id = id,
		x = node.x,
		y = node.y,
		kind = node.type,
		name = node.dn or "",
		stats = stats,
		reminder = reminder,
		flavour = node.flavourText and stripColors(node.flavourText),
		header = tooltipHeader(node),
		ascendancy = node.ascendancyName,
		radius = node.size or (target.overlay and target.overlay.width) or target.width or 0,
		unlock = nodeIds(node.unlockConstraint and node.unlockConstraint.nodes),
		icon = node.icon,
		icon_size = target.width or 0,
		frame_size = (target.overlay and target.overlay.width) or target.width or 0,
		effect = node.activeEffectImage,
		effect_size = target.effect and target.effect.width or 0,
	}
	if node.overlay then
		entry.frames = { unalloc = node.overlay.unalloc, path = node.overlay.path, alloc = node.overlay.alloc }
	end
	if node.type == "ClassStart" then
		entry.icon, entry.frames = nil, nil
	elseif node.type == "AscendClassStart" then
		local middle = "AscendancyMiddle"
		if node.ascendancyName and tree.secondaryAscendNameMap and tree.secondaryAscendNameMap[node.ascendancyName] then
			middle = "Azmeri" .. middle
		end
		entry.icon, entry.frames = nil, { unalloc = middle, path = middle, alloc = middle }
	elseif node.type == "Socket" or node.containJewelSocket then
		entry.icon = nil
		entry.frame_size = target.width or entry.frame_size
	end
	return entry
end

local function classArt(tree, classId, class)
	local entry = { id = classId, name = class.name, start_node = class.startNodeId, ascendancies = { } }
	local bg = class.background
	if bg then
		entry.background = {
			sprite = bg.image,
			x = bg.x * tree.scaleImage,
			y = bg.y * tree.scaleImage,
			size = bg.width,
			ring_sprite = "BGTree",
			ring_size = bg.bg and bg.bg.width or 0,
			active_sprite = "BGTreeActive",
			active_size = bg.active and bg.active.width or 0,
		}
	end
	for ascendId, ascend in pairs(class.classes or { }) do
		if ascendId ~= 0 and ascend.background then
			table.insert(entry.ascendancies, {
				id = ascend.id or ascend.name,
				sprite = ascend.background.image,
				x = ascend.background.x * tree.scaleImage,
				y = ascend.background.y * tree.scaleImage,
				size = ascend.background.width,
				replace = ascend.replace,
				replace_by = ascend.replaceBy,
			})
		end
	end
	return entry
end

-- The passive tree as PoB's PassiveTreeView draws it, so a canvas outside PoB can draw it the
-- same way. Positions and sizes are tree units (y down). Sprites are regions of sheets and
-- images are whole files, both in TreeData/<version>/. Connectors are PoB's textured link
-- quads, one per line state.
function af_tree()
	requireCalculated()
	local tree = build.spec.tree
	local result = {
		version = tree.treeVersion,
		nodes = { },
		connectors = { },
		sprites = { },
		images = { },
		classes = { },
		decorations = { },
	}

	for id, node in pairs(tree.nodes) do
		if node.x and node.group and not node.isProxy and not node.group.isProxy then
			if node.type ~= "OnlyImage" then
				table.insert(result.nodes, treeNode(tree, id, node))
			elseif node.activeEffectImage then
				table.insert(result.decorations, {
					x = node.x,
					y = node.y,
					sprite = node.activeEffectImage,
					size = node.targetSize and node.targetSize.width or 0,
					unlock = nodeIds(node.unlockConstraint and node.unlockConstraint.nodes),
				})
			end
		end
	end

	for _, connector in ipairs(tree.connectors or { }) do
		local quads = { }
		for state, vert in pairs(connector.vert or { }) do
			quads[state] = { vert[1], vert[2], vert[3], vert[4], vert[5], vert[6], vert[7], vert[8] }
		end
		local c = connector.c
		table.insert(result.connectors, {
			a = connector.nodeId1,
			b = connector.nodeId2,
			ascendancy = connector.ascendancyName,
			art = connector.connectionArt .. connector.type,
			uv = { c[9], c[10], c[11], c[12], c[13], c[14], c[15], c[16] },
			quads = quads,
		})
	end

	for sheet, entries in pairs(tree.spriteCoords or { }) do
		for name, coords in pairs(entries) do
			local sprite = tree.spriteMap[name]
			if sprite then
				result.sprites[name] = {
					file = sheet,
					u0 = sprite[1],
					v0 = sprite[2],
					u1 = sprite[3],
					v1 = sprite[4],
					w = coords.w,
					h = coords.h,
				}
			end
		end
	end
	for name, asset in pairs(tree.assets or { }) do
		if type(asset[1]) == "string" then
			result.images[name] = asset[1]
		end
	end
	for classId, class in pairs(tree.classes) do
		table.insert(result.classes, classArt(tree, classId, class))
	end

	return result
end

-- PoB's points counter from its top bar (Build:EstimatePlayerProgress), read from the text PoB
-- shows rather than worked out again: "used / max" for passives, each weapon set and the
-- ascendancy, and the tooltip's estimate of level and progress.
local function passivePoints()
	local display = build.controls and build.controls.pointDisplay
	if not (display and display.str) then
		return nil
	end
	local counts = { }
	for used, max in stripColors(display.str):gmatch("(%-?%d+)%s*/%s*(%-?%d+)") do
		table.insert(counts, { used = tonumber(used), max = tonumber(max) })
	end
	if #counts < 2 then
		return nil
	end
	local weaponSets = { }
	for i = 2, #counts - 1 do
		local code = colorCodes["WEAPONSET" .. (i - 1)]
		counts[i].color = code and code:match("^%^x%x%x%x%x%x%x$") and ("#" .. code:sub(3)) or nil
		table.insert(weaponSets, counts[i])
	end
	local req = stripColors(display.req or "")
	local warnings = { }
	for _, line in ipairs(build.controls.warnings and build.controls.warnings.lines or { }) do
		table.insert(warnings, stripColors(line))
	end
	return {
		passives = counts[1],
		weapon_sets = weaponSets,
		ascendancy = counts[#counts],
		required_level = tonumber(req:match("Required Level: (%d+)")),
		progress = req:match("Act: ([^\n]+)"),
		extra_points = tonumber(req:match("Extra Skillpoints: (%-?%d+)")) or 0,
		warnings = warnings,
	}
end

-- Which nodes the current build has allocated. `weapon_set` is PoE2's weapon-set passive
-- points: 0 for the shared tree, 1 or 2 for nodes that only count with that weapon set.
function af_allocation()
	requireCalculated()
	local spec = build.spec
	local result = {
		version = spec.tree.treeVersion,
		class_id = spec.curClassId,
		ascendancy = spec.curAscendClassBaseName ~= "None" and spec.curAscendClassBaseName or nil,
		nodes = { },
		points = passivePoints(),
		can_undo = spec.undo[2] ~= nil,
		can_redo = spec.redo[1] ~= nil,
	}
	for id, node in pairs(spec.allocNodes) do
		local entry = { id = id, weapon_set = node.allocMode or 0 }
		local override = spec.hashOverrides[id]
		if override then
			local stats = { }
			for _, line in ipairs(override.sd or { }) do
				table.insert(stats, stripColors(line))
			end
			entry.name, entry.stats, entry.icon = override.dn, stats, override.icon
		end
		table.insert(result.nodes, entry)
	end
	return result
end

-- PoB's CompareStatList, returning the changes instead of writing tooltip lines: each display
-- stat that differs, formatted as PoB formats it ("+15", "+4.9%"), and whether it is a gain.
local function statChanges(statList, actor, baseOutput, compareOutput, nodeCount, minion)
	local changes = { }
	if not (actor and baseOutput and compareOutput) then
		return changes
	end
	local skillFlags = actor.mainSkill and actor.mainSkill.activeEffect and actor.mainSkill.activeEffect.statSet
		and actor.mainSkill.activeEffect.statSet.skillFlags or { }
	for _, stat in ipairs(statList or { }) do
		if stat.stat and (not stat.flag or skillFlags[stat.flag]) and not stat.childStat and stat.stat ~= "SkillDPS" then
			local after = compareOutput[stat.stat] or 0
			local before = baseOutput[stat.stat] or 0
			local diff = after - before
			if stat.stat == "FullDPS" and not compareOutput[stat.stat] then
				diff = 0
			end
			if (diff > 0.001 or diff < -0.001)
				and (not stat.condFunc or stat.condFunc(after, compareOutput) or stat.condFunc(before, baseOutput)) then
				local scale = (stat.pc or stat.mod) and 100 or 1
				local change = {
					label = stripColors(stat.label or stat.stat),
					change = formatNumSep(string.format("%+" .. stat.fmt, diff * scale)),
					better = (stat.lowerIsBetter and diff < 0) or (not stat.lowerIsBetter and diff > 0),
					minion = minion,
				}
				if stat.compPercent and after ~= 0 and before ~= 0 then
					change.percent = string.format("%+.1f%%", after / before * 100 - 100)
				end
				if nodeCount then
					change.per_point = formatNumSep(string.format("%+" .. stat.fmt, diff * scale / nodeCount))
				end
				table.insert(changes, change)
			end
		end
	end
	return changes
end

local function allStatChanges(baseOutput, compareOutput, nodeCount)
	local env = build.calcsTab.mainEnv
	local changes = { }
	if compareOutput then
		if env.player.mainSkill and env.player.mainSkill.minion and baseOutput.Minion and compareOutput.Minion then
			changes = statChanges(build.minionDisplayStats, env.minion, baseOutput.Minion, compareOutput.Minion, nodeCount, true)
		end
		for _, change in ipairs(statChanges(build.displayStats, env.player, baseOutput, compareOutput, nodeCount, false)) do
			table.insert(changes, change)
		end
	end
	return changes
end

-- What PoB's tooltip shows when hovering a node, from PassiveTreeView: the stat changes from
-- the node alone and with the nodes it brings along (its path, or for an allocated node the
-- nodes that depend on it), and the nodes PoB highlights while hovering.
function af_node_preview(id)
	requireCalculated()
	local spec = build.spec
	local node = spec.nodes[id]
	if not node then
		error("no passive node " .. tostring(id))
	end
	local calcFunc, calcBase = build.calcsTab:GetMiscCalculator(build)
	local path = (node.alloc and node.depends) or node.path or { }
	local pathNodes = { }
	for _, pathNode in pairs(path) do
		pathNodes[pathNode] = true
	end
	local granted = build.calcsTab.mainEnv.grantedPassives[node.id]
	local leaps = node.intuitiveLeapLikesAffecting or { }

	local nodeOutput, pathOutput
	if node.alloc then
		nodeOutput = calcFunc({ removeNodes = { [node] = true } })
		if #path > 1 then
			pathOutput = calcFunc({ removeNodes = pathNodes })
		end
	elseif granted then
		nodeOutput = calcFunc({ removeNodes = { [node.id] = true } })
	else
		nodeOutput = calcFunc({ addNodes = { [node] = true } })
		if #path > 1 then
			pathOutput = calcFunc({ addNodes = pathNodes })
		end
	end
	local showPath = #path > 1 and not granted and (#leaps == 0 or node.alloc)

	local highlight = { }
	if node.alloc then
		for _, depNode in pairs(node.depends or { }) do
			table.insert(highlight, depNode.id)
		end
	elseif node.path and #leaps == 0 then
		local effective = spec:GetEffectiveAllocationPath(node) or { }
		for _, pathNode in ipairs(effective) do
			table.insert(highlight, pathNode.id)
		end
		if effective.root then
			table.insert(highlight, effective.root.id)
		end
	end

	return {
		action = (node.alloc and "remove") or (granted and "granted") or "add",
		points = (not node.alloc and node.path and node.pathDist) or 0,
		reachable_without_path = #leaps > 0,
		path_length = #path,
		highlight = highlight,
		node_changes = allStatChanges(calcBase, nodeOutput),
		path_changes = showPath and allStatChanges(calcBase, pathOutput, #path) or { },
	}
end

-- The options a node asks for before it is allocated, as PoB's popups list them: Strength,
-- Dexterity or Intelligence for attribute nodes, and the variants of multiple-choice notables.
function af_node_choices(id)
	requireCalculated()
	local spec = build.spec
	local node = spec.nodes[id]
	local treeNode = spec.tree.nodes[id]
	if not (node and treeNode) then
		error("no passive node " .. tostring(id))
	end
	local choices = { }
	local override = spec.hashOverrides[id]
	if treeNode.isAttribute then
		local unlocked = { }
		for _, name in ipairs(spec:GetUnlockedAttributeListForNodeId(id)) do
			unlocked[name] = true
		end
		for index, option in ipairs(treeNode.options or { }) do
			if unlocked[option.dn] then
				local stats = { }
				for _, line in ipairs(option.sd or option.stats or { }) do
					table.insert(stats, stripColors(line))
				end
				table.insert(choices, {
					index = index,
					name = option.dn,
					stats = stats,
					color = ("#" .. (colorCodes[option.dn:upper()] or "^xFFFFFF"):sub(3)),
					selected = node.alloc and override ~= nil and override.dn == option.dn or false,
				})
			end
		end
	elseif treeNode.isMultipleChoiceVariant then
		for index, option in ipairs(treeNode.options or { }) do
			local stats = { }
			for _, line in ipairs(option.sd or option.stats or { }) do
				table.insert(stats, stripColors(line))
			end
			table.insert(choices, {
				index = index,
				name = option.name,
				stats = stats,
				selected = override ~= nil and override.variantEffectId == option.effectId or false,
			})
		end
	end
	return choices
end

local function isGlobalNode(node)
	return node.type == "Keystone" or node.type == "Socket" or node.containJewelSocket
end

-- PassiveTreeView:IsConnectedToWeaponSetNodes, which needs a tree view.
local function connectedToWeaponSetNodes(node)
	for i = 2, #(node.path or { }) do
		if node.path[i].alloc and (node.path[i].allocMode or 0) > 0 then
			return true
		end
	end
	for _, linked in ipairs(node.linked or { }) do
		if linked.alloc and (linked.allocMode or 0) > 0 then
			return true
		end
	end
	return false
end

-- Switches to the ascendancy a clicked ascendancy node belongs to, as PassiveTreeView does
-- before allocating it. Returns a message when PoB would first ask to reset the tree.
local function switchAscendancy(spec, node)
	local current = spec.curAscendClass
	if spec.curAscendClassId ~= 0 and node.ascendancyName == (current.replace or spec.curAscendClassBaseName) then
		return
	end
	if spec.curSecondaryAscendClass and node.ascendancyName == spec.curSecondaryAscendClass.id then
		return
	end
	for ascendClassId, ascendClass in pairs(spec.curClass.classes) do
		if ascendClass.id == node.ascendancyName then
			spec:SelectAscendClass(ascendClassId)
			return
		end
	end
	for classId, class in pairs(spec.tree.classes) do
		for ascendClassId, ascendClass in pairs(class.classes) do
			if ascendClass.id == node.ascendancyName then
				if spec:CountAllocNodes() > 0 and not spec:IsClassConnected(classId) then
					return "Changing class to " .. class.name .. " would reset your passive tree. Connect your tree to one of the "
						.. class.name .. " starting nodes first."
				end
				spec:SelectClass(classId)
				spec:SelectAscendClass(ascendClassId)
				return
			end
		end
	end
end

local function recalculateTree()
	build.buildFlag = true
	-- PoB sets the auto level from the points spent only after calculating, and doesn't
	-- calculate again, so its stats stay one change behind until the next edit.
	for _ = 1, 3 do
		local level = build.characterLevel
		runCallback("OnFrame")
		if build.characterLevel == level then
			break
		end
		build.buildFlag = true
	end
end

-- A left click on a node in PoB's tree: removes an allocated node with the nodes depending on
-- it, or allocates a node with its path. `choice` is an index from af_node_choices, or an
-- attribute name as PoB's hotkeys pick it; for an allocated node it switches the choice instead.
-- Returns the choices when the node needs one, or a message when PoB would refuse.
function af_toggle_node(id, choice)
	requireCalculated()
	local spec = build.spec
	local node = spec.nodes[id]
	if not node then
		error("no passive node " .. tostring(id))
	end
	if type(choice) == "string" then
		choice = node.isAttribute and spec:GetAttributeIndexForNodeId(id, choice) or nil
		if choice == 0 then
			choice = nil
		end
	end
	local function changed()
		spec:AddUndoState()
		recalculateTree()
		return { changed = true, choices = { } }
	end
	local function applyChoice()
		if node.isAttribute then
			spec.attributeIndex = choice
			spec:SwitchAttributeNode(id, choice)
		else
			local option = spec.tree.nodes[id].options[choice]
			return option and spec:SwitchVariantNode(id, option.effectId)
		end
		return true
	end

	if node.alloc then
		if choice and (node.isAttribute or node.isMultipleChoiceVariant) then
			if not applyChoice() then
				return { changed = false, choices = { }, message = "That option isn't available for this node." }
			end
			spec:BuildAllDependsAndPaths()
		else
			if node.isAttribute then
				spec.hashOverrides[id] = nil
			end
			spec:DeallocNode(node)
		end
		return changed()
	end

	if node.ascendancyName then
		local refusal = switchAscendancy(spec, node)
		if refusal then
			return { changed = false, choices = { }, message = refusal }
		end
		node = spec.nodes[id]
		if node.alloc then
			return changed()
		end
	end
	if not node.path then
		return { changed = false, choices = { }, message = "This node can't be reached from your tree." }
	end
	if isGlobalNode(node) and connectedToWeaponSetNodes(node) then
		return { changed = false, choices = { }, message = "Keystones and jewel sockets can't be allocated through weapon set passives." }
	end
	if node.isAttribute or node.isMultipleChoiceVariant then
		if not choice then
			return { changed = false, choices = af_node_choices(id) }
		end
		if not applyChoice() then
			return { changed = false, choices = { }, message = "That option isn't available for this node." }
		end
	end
	spec:AllocNode(node)
	return changed()
end

-- The words of a tree search as PassiveTreeView splits them: "quoted phrases" stay whole, the
-- rest is split on spaces, all lower case.
local function searchWords(query)
	local search = query:lower()
	local words = { }
	for phrase in search:gmatch('"([^"]*)"') do
		table.insert(words, phrase)
		search = search:gsub('"' .. phrase:gsub("([%(%)%.%%%+%-%*%?%[%]%^%$])", "%%%1") .. '"', "")
	end
	for word in search:gmatch("%S+") do
		table.insert(words, word)
	end
	return words
end

-- The nodes PoB's tree search highlights for `query`: every word must appear in the node's
-- name, a stat line, a modifier's name, its type or its ascendancy (PassiveTreeView
-- DoesNodeMatchSearchParams).
function af_search_nodes(query)
	requireCalculated()
	local viewer = build.treeTab.viewer
	local words = searchWords(query or "")
	local ids = { }
	if #words == 0 then
		return ids
	end
	viewer.searchParams = words
	for id, node in pairs(build.spec.nodes) do
		if viewer:DoesNodeMatchSearchParams(build, node) then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	return ids
end

-- TreeTab's "Reset Tree": removes every allocated node but the class start, and clears the
-- attribute choices. Like PoB, it adds an undo state, so af_undo_tree brings the tree back.
-- Returns whether anything was allocated.
function af_reset_tree()
	requireCalculated()
	local spec = build.spec
	local any = false
	for _, node in pairs(spec.allocNodes) do
		if node.type ~= "ClassStart" and node.type ~= "AscendClassStart" then
			any = true
			break
		end
	end
	if not any then
		return false
	end
	wipeTable(spec.hashOverrides)
	spec:ResetNodes()
	spec:BuildAllDependsAndPaths()
	spec:AddUndoState()
	recalculateTree()
	return true
end

-- TreeTab's Ctrl+Z. Returns whether there was a change to undo.
function af_undo_tree()
	requireCalculated()
	if not build.spec.undo[2] then
		return false
	end
	build.spec:Undo()
	recalculateTree()
	return true
end

-- TreeTab's Ctrl+Y. Returns whether there was an undone change to redo.
function af_redo_tree()
	requireCalculated()
	if not build.spec.redo[1] then
		return false
	end
	build.spec:Redo()
	recalculateTree()
	return true
end
