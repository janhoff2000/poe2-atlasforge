import { useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { HStack, VStack } from "@/components/ui/layout";
import { NavItem } from "@/components/ui/nav-item";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { useEngine } from "./use-engine";
import { mcpExecutable } from "./engine";

const clients = ["Codex", "Claude Desktop", "Claude Code", "Gemini CLI"];

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setError("");
    } catch (reason) {
      setCopied(false);
      setError(String(reason));
    }
  }

  return (
    <VStack gap="xs" padding="sm" className="rounded-md border bg-background">
      <HStack gap="sm" justify="between" align="center">
        <Text variant="caption1" tone="secondary">{label}</Text>
        <Button size="icon-xs" variant="ghost" aria-label={`${copied ? "Copied" : "Copy"} ${label}`} onClick={copy} onBlur={() => setCopied(false)}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </HStack>
      <Text variant="footnote" className="select-all whitespace-pre-wrap wrap-anywhere">{value}</Text>
      {error && <Text role="alert" variant="footnote" className="text-loss">Select the text and press Ctrl+C to copy it. {error}</Text>}
    </VStack>
  );
}

function Instructions({ client, path }: { client: string; path: string }) {
  const quoted = `'${path.replaceAll("'", "''")}'`;
  if (client === "Claude Desktop") {
    return (
      <VStack gap="sm">
        <Text variant="footnote">Open Settings → Developer → Edit Config. If you already have servers, merge the wraeforge entry into mcpServers and keep the others.</Text>
        <CopyField label="Claude configuration" value={JSON.stringify({ mcpServers: { wraeforge: { command: path } } }, null, 2)} />
        <Text variant="footnote">Save the file, quit Claude completely and reopen it. Check for Wraeforge in the tools menu.</Text>
      </VStack>
    );
  }
  if (client === "Codex") {
    return (
      <VStack gap="sm">
        <Text variant="footnote">In Settings → MCP servers, add or edit wraeforge. Choose STDIO, paste this path into Command and leave arguments empty.</Text>
        <CopyField label="Server path" value={path} />
        <Text variant="footnote">Save and restart the connection. In a local chat, use /mcp to check for wraeforge.</Text>
        <CopyField label="PowerShell alternative for Codex CLI" value={`codex mcp add wraeforge -- ${quoted}`} />
      </VStack>
    );
  }
  const claude = client === "Claude Code";
  const command = claude ? "claude mcp add --transport stdio --scope user wraeforge --" : "gemini mcp add --scope user wraeforge";
  return (
    <VStack gap="sm">
      <Text variant="footnote">With {client} installed, run this command in PowerShell to add Wraeforge for your Windows account.</Text>
      <CopyField label="PowerShell command" value={`${command} ${quoted}`} />
      <Text variant="footnote">Restart {client} and run {claude ? "claude" : "gemini"} mcp list in PowerShell to check the connection.</Text>
    </VStack>
  );
}

function SetupGuide() {
  const [index, setIndex] = useState(0);
  const { value: path, error } = useEngine(mcpExecutable, []);

  if (error) return <Text role="alert" className="text-loss">{error}</Text>;
  if (!path) return <Text tone="secondary">Finding the MCP server…</Text>;
  return (
    <VStack gap="md">
      <SegmentedControl label="Assistant" options={clients} value={index} onChange={setIndex} stretch />
      <Instructions key={index} client={clients[index]} path={path} />
    </VStack>
  );
}

export function AssistantSetup() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <NavItem icon={Sparkles}>AI assistants</NavItem>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle><Text as="span" variant="title3">Connect an AI assistant</Text></DialogTitle>
          <DialogDescription>
            <Text as="span" variant="footnote">
              Your assistant starts the Wraeforge MCP server on this PC. It can read saved builds and test changes. Keep Wraeforge open to approve saves here.
            </Text>
          </DialogDescription>
        </DialogHeader>
        <SetupGuide />
        <Text variant="footnote" tone="secondary">Use a local session. If you already connected atlasforge, keep that entry instead of adding a second server. To disconnect, remove the entry from your assistant’s MCP settings.</Text>
      </DialogContent>
    </Dialog>
  );
}
