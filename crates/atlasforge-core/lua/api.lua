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

-- SkillsTab:ReconcileSocketGroupWeaponSets, which PoB runs whenever its Skills tab is drawn:
-- groups are switched off in weapon sets whose weapons can't use them, and on in every set when
-- they reserve Spirit in all of them. PoB's version adds its own undo step, which would split one
-- change into two here, so this repeats its loop and leaves undo to the caller.
local function settleWeaponSets()
	local skillsTab = build.skillsTab
	skillsTab:CacheSocketGroupWeaponSetValidity(build.calcsTab.mainEnv)
	local count = build.itemsTab:GetWeaponSetCount()
	local changed = false
	for _, group in ipairs(skillsTab.socketGroupList) do
		if group.enabled and not skillsTab:IsSocketGroupWeaponSetLocked(group) then
			for set = 1, count do
				skillsTab:IsSocketGroupWeaponSetValid(group, set)
			end
			if group.forcedBoth then
				for set = 1, count do
					changed = changed or not group["set" .. set]
					group["set" .. set] = true
				end
			else
				local validity = skillsTab.weaponSetValidityCache[group]
				if skillsTab:HasWeaponSetValidity(validity) then
					changed = skillsTab:ApplySocketGroupWeaponSetValidity(group, validity) or changed
				end
			end
		end
	end
	if changed then
		build.buildFlag = true
		runCallback("OnFrame")
	end
end

function af_new_build()
	newBuild()
	requireCalculated()
	settleWeaponSets()
	-- Only loading a saved build starts the tree's and skills' undo history, so in PoB the
	-- first change to a new build can't be undone.
	build.spec:ResetUndo()
	build.skillsTab:ResetUndo()
end

function af_load_xml(xmlText, name)
	loadBuildFromXML(xmlText, name or "Imported build")
	requireCalculated()
	settleWeaponSets()
	build.skillsTab:ResetUndo()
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
	if skillFlags.disable then
		result.character.main_skill_disabled = mainSkill.disableReason or "This skill can't be used"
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

-- A node as PassiveTreeView draws it: an icon (greyed until allocated), a frame per state and
-- a glow behind it. Sizes are half extents in tree units, as PoB's DrawAsset uses them.
local function treeNode(tree, id, node)
	local target = node.targetSize or { }
	local stats = { }
	for _, line in ipairs(node.sd or { }) do
		table.insert(stats, stripColors(line))
	end
	local entry = {
		id = id,
		x = node.x,
		y = node.y,
		kind = node.type,
		name = node.dn or "",
		stats = stats,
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
			entry.chosen = { name = override.dn, stats = stats, icon = override.icon }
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

-- PoB's escape colours: ^0-^9 are SimpleGraphic's fixed palette, ^xRRGGBB any colour.
local digitColors = {
	["0"] = "#000000", ["1"] = "#ff0000", ["2"] = "#00ff00", ["3"] = "#0000ff", ["4"] = "#ffff00",
	["5"] = "#ff00ff", ["6"] = "#00ffff", ["7"] = "#ffffff", ["8"] = "#b3b3b3", ["9"] = "#666666",
}

-- One line of tooltip text as runs of colour. `color` is the colour the line starts in, as
-- Tooltip:AddLine carries it over from the wrapped line before; returns the colour it ends in.
local function colorRuns(text, color)
	local runs = { }
	local pos = 1
	while pos <= #text do
		local hex = text:match("^%^x(%x%x%x%x%x%x)", pos)
		local digit = not hex and text:match("^%^(%d)", pos)
		if hex then
			color = "#" .. hex:lower()
			pos = pos + 8
		elseif digit then
			color = digitColors[digit]
			pos = pos + 2
		else
			local stop = text:find("%^[x%d]", pos + 1) or (#text + 1)
			local piece = text:sub(pos, stop - 1)
			if #runs > 0 and runs[#runs].color == color then
				runs[#runs].text = runs[#runs].text .. piece
			else
				table.insert(runs, { text = piece, color = color })
			end
			pos = stop
		end
	end
	return runs, color
end

-- Stands in for PoB's Tooltip, keeping what PoB adds instead of drawing it. PoB's tips name its
-- own keys and clicks, which Atlasforge doesn't share, so they are left out.
local function tooltipRecorder()
	local recorder = { lines = { } }
	function recorder:AddLine(size, text, font, background)
		if not text or text:sub(1, #colorCodes.TIP) == colorCodes.TIP or stripColors(text):match("^Tip:") then
			return
		end
		local color = "#ffffff"
		for line in (text .. "\n"):gmatch("([^\n]*)\n") do
			local runs
			runs, color = colorRuns(line, color)
			local indent = #(line:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):match("^ *"))
			if runs[1] then
				runs[1].text = runs[1].text:gsub("^ +", "")
				if runs[1].text == "" then
					table.remove(runs, 1)
				end
			end
			if runs[1] then
				table.insert(self.lines, {
					kind = "text",
					size = size,
					font = font or "VAR",
					center = self.center == true,
					striped = background ~= nil,
					indented = indent > 0,
					runs = runs,
				})
			else
				table.insert(self.lines, { kind = "blank", size = size })
			end
		end
	end
	function recorder:AddSeparator(size)
		local last = self.lines[#self.lines]
		if last and last.kind ~= "separator" then
			table.insert(self.lines, { kind = "separator", size = size or 10 })
		end
	end
	function recorder:Clear()
		self.lines = { }
	end
	function recorder:SetRecipe() end
	recorder.AddBuildPlannerNote = new("Tooltip").AddBuildPlannerNote
	return recorder
end

-- A recorder's lines without the separator PoB leaves at the end once the tips are gone.
local function recordedLines(recorder)
	local lines = recorder.lines
	while lines[#lines] and lines[#lines].kind == "separator" do
		table.remove(lines)
	end
	return lines
end

-- PassiveTreeView:AddNodeTooltip for a node as hovering it on PoB's tree shows it, and the
-- tooltips of the skills it grants, which PoB draws beside it.
local function nodeTooltip(node)
	local viewer = build.treeTab.viewer
	local incSmallPassiveSkillEffect = 0
	for _, allocated in pairs(build.spec.allocNodes) do
		incSmallPassiveSkillEffect = incSmallPassiveSkillEffect + allocated.modList:Sum("INC", nil, "SmallPassiveSkillEffect")
	end
	local tooltip, skills = tooltipRecorder(), tooltipRecorder()
	local skillTooltip = viewer.skillTooltip
	viewer.skillTooltip = skills
	local ok, err = pcall(viewer.AddNodeTooltip, viewer, tooltip, node, build, incSmallPassiveSkillEffect)
	viewer.skillTooltip = skillTooltip
	if not ok then
		error(err, 0)
	end
	local title = table.remove(tooltip.lines, 1)
	return {
		header = tooltip.tooltipHeader or "UNKNOWN",
		title = title,
		lines = recordedLines(tooltip),
		skills = recordedLines(skills),
	}
end



-- What hovering a node shows in PoB: its tooltip, and the nodes PoB highlights while hovering.
function af_node_preview(id)
	requireCalculated()
	local spec = build.spec
	local node = spec.nodes[id]
	if not node then
		error("no passive node " .. tostring(id))
	end
	local granted = build.calcsTab.mainEnv.grantedPassives[node.id]
	local leaps = node.intuitiveLeapLikesAffecting or { }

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
		highlight = highlight,
		tooltip = nodeTooltip(node),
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

local function recalculateSettled()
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
	settleWeaponSets()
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
		recalculateSettled()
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
	recalculateSettled()
	return true
end

-- TreeTab's Ctrl+Z. Returns whether there was a change to undo.
function af_undo_tree()
	requireCalculated()
	if not build.spec.undo[2] then
		return false
	end
	build.spec:Undo()
	recalculateSettled()
	return true
end

-- TreeTab's Ctrl+Y. Returns whether there was an undone change to redo.
function af_redo_tree()
	requireCalculated()
	if not build.spec.redo[1] then
		return false
	end
	build.spec:Redo()
	recalculateSettled()
	return true
end

-- PoB's "^xRRGGBB" colour codes as "#RRGGBB"; nil for the grey of unknown gems.
local function hexColor(code)
	return type(code) == "string" and code:match("^%^x%x%x%x%x%x%x$") and "#" .. code:sub(3) or nil
end

local function attributeColor(effect)
	local name = ({ "STRENGTH", "DEXTERITY", "INTELLIGENCE" })[effect and effect.color or 0] or "NORMAL"
	return hexColor(colorCodes[name])
end

-- Where Tooltip's getSkillAssetByName finds a skill's square icon: "<atlas>/<layer>" in PoB's
-- Data/Skills, layers counted from 1. Nil for skills without art, which is most supports.
local gemIconLayers
local function gemIcon(effect)
	local path = effect and effect.icon
	if not path or not data.skillAssets then
		return nil
	end
	if not gemIconLayers then
		gemIconLayers = { }
		for file, entries in pairs(data.skillAssets.ddsCoords or { }) do
			if file:match("^gem%-icons_") then
				for name, layer in pairs(entries) do
					if type(layer) == "number" then
						gemIconLayers[name] = file .. "/" .. layer
					end
				end
			end
		end
	end
	return gemIconLayers[path]
end

-- SkillsTab's isGeneratedSourceGem: the first gem of a group an item or the tree grants.
local function generatedGem(group, index)
	return index == 1 and (group.source or group.sourceItem or group.sourceNode) ~= nil
end

-- The active skill set's socket groups as SkillsTab and SkillListControl show them. Positions
-- count from 0.
-- SkillsTab shows a gem's Count and Corrupt fields only when it grants a skill of its own
-- (slot.count.shown and slot.corruptLevel.shown); Corrupt also not for skills from items or the tree.
local function grantsSkill(gem)
	local list = gem.gemData and gem.gemData.grantedEffectList or { gem.grantedEffect }
	for index, effect in ipairs(list) do
		if not effect.support and not effect.hideFromSideBar and (not effect.hasGlobalEffect or gem["enableGlobal" .. index]) then
			return true
		end
	end
	return false
end

local function corruptible(gem)
	local effect = gem.grantedEffect or gem.gemData and gem.gemData.grantedEffect
	if gem.fromItem or gem.fromTree or effect and (effect.fromItem or effect.fromTree) then
		return false
	end
	return grantsSkill(gem)
end

-- SkillsTab's corruptOption, by name.
local corruptions = {
	not_corrupted = { corrupted = false, level = 0 },
	plus_one_level = { corrupted = true, level = 1 },
	corrupted = { corrupted = true, level = 0 },
	minus_one_level = { corrupted = true, level = -1 },
}

local function corruption(gem)
	if gem.corruptLevel == 1 then
		return "plus_one_level"
	elseif gem.corruptLevel == -1 then
		return "minus_one_level"
	elseif gem.corrupted == true then
		return "corrupted"
	end
	return "not_corrupted"
end

-- One of a group's active skills, as the sidebar's main skill controls show it (Build.lua's
-- RefreshSkillSelectControls): the gem it comes from, and its stat sets ("Buff", "Explosion") and
-- parts with the one chosen. Supports can grant skills, so the gem is not always the first.
local function groupSkill(group, activeSkill, calculated)
	local effect = activeSkill.activeEffect
	local source = effect and effect.srcInstance
	local granted = effect and effect.grantedEffect
	local gemIndex
	for index, gem in ipairs(group.gemList) do
		if gem == source then
			gemIndex = index - 1
		end
	end
	local statSets, parts = { }, { }
	for _, statSet in ipairs(granted and granted.statSets or { }) do
		table.insert(statSets, statSet.label or "")
	end
	for _, part in ipairs(granted and granted.parts or { }) do
		table.insert(parts, part.name or "")
	end
	local chosenSet = source and source.statSet and granted and source.statSet[granted.id] or 1
	return {
		name = build.calcsTab.calcs.getActiveSkillDisplayName(activeSkill),
		gem = gemIndex,
		stat_sets = statSets,
		stat_set = math.max(chosenSet - 1, 0),
		parts = parts,
		part = math.max((source and source.skillPart or 1) - 1, 0),
		disabled = calculated and calculated.disabled,
	}
end

-- Why the calculation turned each of a group's skills off (Build.lua's "Skill disabled:"), keyed
-- by gem and granted effect, since the calculated skills are copies of the group's.
local function disabledSkills(group)
	local env = build.calcsTab.mainEnv
	local found = { }
	for _, activeSkill in ipairs(env and env.player.activeSkillList or { }) do
		local effect = activeSkill.activeEffect
		local flags = effect and effect.statSet and effect.statSet.skillFlags
		if activeSkill.socketGroup == group and flags and flags.disable then
			found[#found + 1] = {
				source = effect.srcInstance,
				granted = effect.grantedEffect,
				disabled = activeSkill.disableReason or "This skill can't be used",
			}
		end
	end
	return function(activeSkill)
		local effect = activeSkill.activeEffect
		for _, entry in ipairs(found) do
			if effect and entry.source == effect.srcInstance and entry.granted == effect.grantedEffect then
				return entry
			end
		end
	end
end

-- SkillsTab's Set 1/2/3 checkboxes: which weapon sets the group is used in, which of them its
-- skill can be used with at all, and why the choice may be out of the user's hands.
-- What grants a group, as SkillsTab:AddSocketGroupTooltip names its source. Default attacks
-- come from the item in their slot.
local function grantedBy(group)
	if group.source == nil then
		return nil
	end
	local item = group.sourceItem
	if not item and group.source == "Default Attack" then
		local slot = group.slot and build.itemsTab.slots[group.slot]
		item = slot and build.itemsTab.items[slot.selItemId]
		if not item then
			return { kind = "unarmed" }
		end
	end
	if item then
		return { kind = "item", name = item.title or item.name, color = hexColor(colorCodes[item.rarity or "NORMAL"]) }
	end
	if group.sourceNode then
		return { kind = "passive", id = group.sourceNode.id, name = group.sourceNode.dn or group.sourceNode.name }
	end
	if group.source == "Thorns" then
		return { kind = "thorns" }
	end
	error("unknown source of socket group " .. tostring(group.displayLabel) .. ": " .. tostring(group.source))
end

local function weaponSets(group)
	local skillsTab = build.skillsTab
	local sets = { }
	for set = 1, build.itemsTab:GetWeaponSetCount() do
		table.insert(sets, {
			enabled = group["set" .. set] ~= false,
			usable = skillsTab:IsSocketGroupWeaponSetValid(group, set),
		})
	end
	local fixed
	if skillsTab:IsSocketGroupWeaponSetLocked(group) then
		fixed = group.source == "Default Attack"
			and "Default attacks can only be used in the weapon set that grants them."
			or "Skills from items in weapon slots can only be used in that item's weapon set."
	elseif group.forcedBoth then
		fixed = "This skill reserves Spirit in every weapon set, so it's used in all of them."
	end
	return sets, fixed
end

function af_skills()
	requireCalculated()
	local skillsTab = build.skillsTab
	local calcs = build.calcsTab.calcs
	local groups = { }
	for _, group in ipairs(skillsTab.socketGroupList) do
		local skills = { }
		local calculated = disabledSkills(group)
		for _, activeSkill in ipairs(group.displaySkillList or { }) do
			table.insert(skills, groupSkill(group, activeSkill, calculated(activeSkill)))
		end
		local sets, setsFixed = weaponSets(group)
		local gems = { }
		for index, gem in ipairs(group.gemList) do
			local effect = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
			table.insert(gems, {
				name = (gem.nameSpec or "") ~= "" and gem.nameSpec or (effect and effect.name) or "?",
				gem_id = gem.gemId,
				has_tooltip = gem.gemData ~= nil,
				game_id = gem.gemData and gem.gemData.gameId,
				level = gem.level or 1,
				max_level = gem.gemData and gem.gemData.naturalMaxLevel or nil,
				quality = gem.quality or 0,
				enabled = gem.enabled ~= false,
				support = effect and effect.support == true or false,
				meta = gem.gemData and gem.gemData.tags and gem.gemData.tags.meta == true or false,
				color = hexColor(gem.color),
				icon = gemIcon(effect),
				error = gem.errMsg,
				required_level = gem.reqLevel,
				fixed = generatedGem(group, index),
				count = gem.count or 1,
				has_count = not generatedGem(group, index) and grantsSkill(gem),
				corruption = corruption(gem),
				corruptible = corruptible(gem),
			})
		end
		table.insert(groups, {
			label = group.label or "",
			display_label = group.displayLabel or "",
			enabled = group.enabled ~= false,
			full_dps = group.includeInFullDPS == true,
			granted_by = grantedBy(group),
			slot = group.slot,
			deletable = group.source == nil,
			takes_supports = not group.noSupports,
			main_skill = math.max((group.mainActiveSkill or 1) - 1, 0),
			weapon_sets = sets,
			weapon_sets_fixed = setsFixed,
			skills = skills,
			gems = gems,
		})
	end
	local main = build.mainSocketGroup
	return {
		groups = groups,
		main_group = main and groups[main] and main - 1 or nil,
		can_undo = skillsTab.undo[2] ~= nil,
		can_redo = skillsTab.redo[1] ~= nil,
	}
end

-- The gems PoB's gem picker offers (GemSelectControl:PopulateGemList and FilterSupport, without
-- legacy gems), less those SkillsTab refuses as active skills, by name.
function af_gem_list()
	local gems = { }
	for id, gemData in pairs(build.data.gems) do
		local effect = gemData.grantedEffect
		if not effect.fromItem and not effect.fromTree and not effect.hideFromSideBar and not gemData.uniqueTriggered then
			local first = effect.levels and effect.levels[1]
			table.insert(gems, {
				id = id,
				game_id = gemData.gameId,
				name = gemData.name,
				support = effect.support == true,
				lineage = effect.isLineage == true,
				legacy = effect.legacy == true,
				color = attributeColor(effect),
				icon = gemIcon(effect),
				max_level = gemData.naturalMaxLevel or 1,
				required_level = first and first.levelRequirement or 1,
				tags = gemData.tagString or "",
			})
		end
	end
	table.sort(gems, function(a, b)
		return a.name < b.name
	end)
	return gems
end

-- SkillsTab's Gem Options section, by our names for its values.
local defaultLevels = {
	normal_maximum = "normalMaximum",
	corrupted_maximum = "corruptedMaximum",
	character_level = "characterLevel",
}
local supportShows = { all = "ALL", lineage = "LINEAGE", normal = "NORMAL" }

local function keyOf(map, value, fallback)
	for key, pobValue in pairs(map) do
		if pobValue == value then
			return key
		end
	end
	return fallback
end

function af_gem_options()
	local skillsTab = build.skillsTab
	return {
		sort_by_dps = skillsTab.sortGemsByDPS ~= false,
		sort_field = skillsTab.sortGemsByDPSField or "CombinedDPS",
		default_level = keyOf(defaultLevels, skillsTab.defaultGemLevel, "normal_maximum"),
		default_quality = skillsTab.defaultGemQuality or 0,
		show_supports = keyOf(supportShows, skillsTab.showSupportGemTypes, "all"),
		show_legacy = skillsTab.showLegacyGems == true,
	}
end

function af_set_gem_options(options)
	local skillsTab = build.skillsTab
	skillsTab.sortGemsByDPS = options.sort_by_dps == true
	skillsTab.sortGemsByDPSField = options.sort_field
	skillsTab.defaultGemLevel = defaultLevels[options.default_level] or "normalMaximum"
	skillsTab.defaultGemQuality = math.max(math.min(options.default_quality or 0, 23), 0)
	skillsTab.showSupportGemTypes = supportShows[options.show_supports] or "ALL"
	skillsTab.showLegacyGems = options.show_legacy == true
	skillsTab.controls.defaultQuality:SetText(skillsTab.defaultGemQuality)
	return af_gem_options()
end

-- GemSelectControl:UpdateSortCache and CalcOutputWithThisGem: for a gem picker on a group, which
-- supports can support its skills, and the sort stat with each candidate added. Like PoB, only
-- supports that fit and skill gems with a global effect (auras, heralds) are calculated.
function af_rank_gems(groupPosition, supports)
	requireCalculated()
	local skillsTab = build.skillsTab
	local group = skillsTab.socketGroupList[(groupPosition or -1) + 1]
	if not group then
		error("no socket group " .. tostring(groupPosition))
	end
	local field = skillsTab.sortGemsByDPSField or "CombinedDPS"
	local useFullDPS = field == "FullDPS"
	local function value(output)
		return useFullDPS and output.FullDPS or (output.Minion and output.Minion.CombinedDPS) or output[field] or 0
	end
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local options = { nodeAlloc = true, requirementsItems = true, requirementsGems = true, skipEHP = field ~= "TotalEHP", fullDPSOnly = useFullDPS }
	local ranked = { }
	local slot = #group.gemList + 1
	for id, gemData in pairs(build.data.gems) do
		local effect = gemData.grantedEffect
		if (effect.support == true) == (supports == true) and not effect.fromItem and not effect.fromTree then
			local canSupport = false
			if effect.support then
				for _, activeSkill in ipairs(group.displaySkillList or { }) do
					if calcLib.canGrantedEffectSupportActiveSkill(effect, activeSkill) then
						canSupport = true
						break
					end
				end
			end
			local entry = { id = id, can_support = canSupport }
			if canSupport or (effect.hasGlobalEffect and not effect.support) then
				local level = skillsTab:ProcessGemLevel(gemData)
				group.gemList[slot] = {
					level = level, quality = skillsTab.defaultGemQuality or 0, count = 1, enabled = true,
					enableGlobal1 = true, enableGlobal2 = true, gemId = id, nameSpec = gemData.name,
					skillId = gemData.grantedEffectId, gemData = gemData,
					corrupted = skillsTab.defaultCorruptionState, corruptLevel = skillsTab.defaultCorruptionLevel,
				}
				local ok, output = pcall(calcFunc, nil, useFullDPS, options)
				group.gemList[slot] = nil
				if ok and output then
					entry.value = value(output)
				end
			end
			table.insert(ranked, entry)
		end
	end
	return { field = field, base = value(base), gems = ranked }
end

-- Where getSkillAssetByName finds a skill's background art: "<atlas>/<layer>", and the part of
-- the layer the art fills.
local function gemBackground(id)
	for file, entries in pairs(data.skillAssets and data.skillAssets.ddsCoords or { }) do
		local entry = file:match("^gem%-backgrounds_") and entries[id]
		if type(entry) == "table" and entry[5] then
			local atlasWidth, atlasHeight = file:match("_(%d+)_(%d+)_")
			return {
				art = file .. "/" .. entry[5],
				width = entry[3] + 1,
				height = entry[4] + 1,
				atlas_width = tonumber(atlasWidth),
				atlas_height = tonumber(atlasHeight),
			}
		end
	end
	return nil
end

-- GemSelectControl's tooltip for a gem: a gem in a socket group ({ group, gem }, positions from 0),
-- as when hovering it, or any gem by id ({ id }) at the Gem Options' default level and quality, as
-- in the gem picker's list. With a group ({ id, group }), also what adding the gem to it would
-- change, as the picker's "Selecting this gem will give you:" (CalcOutputWithThisGem, a full calc).
function af_gem_tooltip(target)
	requireCalculated()
	local skillsTab = build.skillsTab
	local gemInstance
	if target.id then
		local gemData = build.data.gems[target.id]
		if not gemData then
			error("no gem " .. tostring(target.id))
		end
		gemInstance = {
			level = skillsTab:ProcessGemLevel(gemData),
			quality = skillsTab.defaultGemQuality or 0,
			count = 1,
			enabled = true,
			enableGlobal1 = true,
			enableGlobal2 = true,
			gemId = gemData.id,
			nameSpec = gemData.name,
			skillId = gemData.grantedEffectId,
			gemData = gemData,
			corruptLevel = skillsTab.defaultCorruptionLevel,
			corrupted = skillsTab.defaultCorruptionState == true,
		}
	else
		local group = skillsTab.socketGroupList[(target.group or -1) + 1]
		gemInstance = group and group.gemList[(target.gem or -1) + 1]
		if not (gemInstance and gemInstance.gemData) then
			error("no gem " .. tostring(target.gem) .. " in socket group " .. tostring(target.group))
		end
	end
	local changes
	if target.id and target.group then
		local group = skillsTab.socketGroupList[target.group + 1]
		if not group then
			error("no socket group " .. tostring(target.group))
		end
		local calcFunc, calcBase = build.calcsTab:GetMiscCalculator()
		local slot = #group.gemList + 1
		group.gemList[slot] = copyTable(gemInstance, true)
		local ok, output = pcall(calcFunc, nil, (skillsTab.sortGemsByDPSField or "CombinedDPS") == "FullDPS")
		group.gemList[slot] = nil
		if not ok then
			error(output)
		end
		changes = allStatChanges(calcBase, output)
	end
	local tooltip = tooltipRecorder()
	LoadModule("Classes/GemTooltip").AddGemTooltip(tooltip, build, gemInstance, { })
	local effect = gemInstance.gemData.grantedEffect
	return {
		icon = gemIcon(effect),
		background = gemBackground(effect.id),
		lineage = effect.isLineage == true,
		lines = tooltip.lines,
		changes = changes,
	}
end

-- One change on the Skills tab, made as SkillsTab and SkillListControl make it: the change,
-- ProcessSocketGroup, an undo state, then a calculation. `edit.kind` names it; positions count
-- from 0.
function af_edit_skills(edit)
	requireCalculated()
	local skillsTab = build.skillsTab
	local list = skillsTab.socketGroupList
	local kind = edit.kind
	local function refused(message)
		return { changed = false, message = message }
	end

	if kind == "undo" or kind == "redo" then
		if kind == "undo" and not skillsTab.undo[2] or kind == "redo" and not skillsTab.redo[1] then
			return { changed = false }
		end
		if kind == "undo" then
			skillsTab:Undo()
		else
			skillsTab:Redo()
		end
		recalculateSettled()
		return { changed = true }
	end

	if kind == "new_group" then
		local group = { label = "", enabled = true, gemList = { } }
		table.insert(list, group)
		skillsTab:ProcessSocketGroup(group)
	else
		local groupIndex = (edit.group or -1) + 1
		local group = list[groupIndex]
		if not group then
			error("no socket group " .. tostring(edit.group))
		end
		if kind == "set_main" then
			build.mainSocketGroup = groupIndex
			if edit.skill then
				group.mainActiveSkill = edit.skill + 1
			end
		elseif kind == "stat_set" or kind == "part" then
			local activeSkill = group.displaySkillList and group.displaySkillList[(edit.skill or 0) + 1]
			local effect = activeSkill and activeSkill.activeEffect
			if not effect or not effect.srcInstance then
				return refused("That skill isn't in this group any more.")
			end
			local source = effect.srcInstance
			if kind == "stat_set" then
				source.statSet = source.statSet or { }
				source.statSet[effect.grantedEffect.id] = edit.index + 1
			else
				source.skillPart = edit.index + 1
			end
		elseif kind == "weapon_set" then
			local set = (edit.set or -1) + 1
			local count = build.itemsTab:GetWeaponSetCount()
			if set < 1 or set > count then
				error("no weapon set " .. tostring(edit.set))
			end
			local _, fixed = weaponSets(group)
			if fixed then
				return refused(fixed)
			end
			if edit.enabled then
				if not skillsTab:IsSocketGroupWeaponSetValid(group, set) then
					return refused("This skill can't be used with the weapons in set " .. set .. ".")
				end
			else
				local otherEnabled = false
				for other = 1, count do
					otherEnabled = otherEnabled or other ~= set and group["set" .. other] ~= false
				end
				if not otherEnabled then
					return refused("A skill has to be used in at least one weapon set.")
				end
			end
			group["set" .. set] = edit.enabled == true
		elseif kind == "group" then
			if edit.enabled ~= nil then
				group.enabled = edit.enabled
			end
			if edit.full_dps ~= nil then
				group.includeInFullDPS = edit.full_dps
			end
			if edit.label ~= nil then
				group.label = edit.label
				skillsTab:ProcessSocketGroup(group)
			end
		elseif kind == "delete_group" then
			if group.source then
				return refused("This group comes from an equipped item, so it can't be deleted.")
			end
			table.remove(list, groupIndex)
			if skillsTab.displayGroup == group then
				skillsTab:SetDisplayGroup()
			end
			if (build.mainSocketGroup or 1) > groupIndex then
				build.mainSocketGroup = build.mainSocketGroup - 1
			end
			local input = build.calcsTab.input
			if (input.skill_number or 1) > groupIndex then
				input.skill_number = input.skill_number - 1
			end
		elseif kind == "add_gem" then
			if not build.data.gems[edit.gem_id] then
				error("no gem " .. tostring(edit.gem_id))
			end
			local gem = {
				nameSpec = "", level = 1, quality = skillsTab.defaultGemQuality or 0, enabled = true,
				enableGlobal1 = true, enableGlobal2 = true, count = 1, new = true, corrupted = false,
				corruptLevel = 0, gemId = edit.gem_id,
			}
			table.insert(group.gemList, gem)
			skillsTab:ProcessSocketGroup(group)
			gem.level = skillsTab:ProcessGemLevel(gem.gemData)
			gem.naturalMaxLevel = gem.level
			if skillsTab.defaultCorruptionLevel == 1 then
				gem.corrupted = true
				gem.corruptLevel = 1
			end
			skillsTab:ProcessSocketGroup(group)
		elseif kind == "gem" or kind == "remove_gem" then
			local gemIndex = (edit.gem or -1) + 1
			local gem = group.gemList[gemIndex]
			if not gem then
				error("no gem " .. tostring(edit.gem) .. " in socket group " .. tostring(edit.group))
			end
			if generatedGem(group, gemIndex) then
				return refused("This skill comes from an equipped item, so it can't be changed here.")
			end
			if kind == "remove_gem" then
				table.remove(group.gemList, gemIndex)
			else
				if edit.level then
					gem.level = edit.level
				end
				if edit.count then
					gem.count = edit.count
				end
				if edit.corruption then
					local option = corruptions[edit.corruption]
					if not option then
						error("unknown corruption " .. tostring(edit.corruption))
					end
					gem.corrupted = option.corrupted
					gem.corruptLevel = option.level
				end
				if edit.quality then
					gem.quality = edit.quality
				end
				if edit.enabled ~= nil then
					if not (gem.gemData and gem.gemData.vaalGem) then
						gem.enableGlobal1 = true
						gem.enableGlobal2 = true
					end
					gem.enabled = edit.enabled
				end
			end
			skillsTab:ProcessSocketGroup(group)
		else
			error("unknown skill edit " .. tostring(kind))
		end
	end
	recalculateSettled()
	skillsTab:AddUndoState()
	return { changed = true }
end
