"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Key, Mic, Brain, Database, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SettingsPage() {
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Configure API keys and interview preferences</p>
      </div>

      <Tabs defaultValue="api">
        <TabsList className="mb-6">
          <TabsTrigger value="api">API Keys</TabsTrigger>
          <TabsTrigger value="interview">Interview</TabsTrigger>
          <TabsTrigger value="voice">Voice</TabsTrigger>
        </TabsList>

        <TabsContent value="api">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <Card className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Brain className="h-4 w-4 text-indigo-400" /> OpenAI
                </CardTitle>
                <CardDescription>Used for interview questions, code analysis, and reports</CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="openai">API Key</Label>
                <Input
                  id="openai"
                  type="password"
                  placeholder="sk-..."
                  className="mt-1.5"
                />
              </CardContent>
            </Card>

            <Card className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Mic className="h-4 w-4 text-indigo-400" /> ElevenLabs
                </CardTitle>
                <CardDescription>Text-to-speech for the AI voice interviewer</CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="elevenlabs">API Key</Label>
                <Input
                  id="elevenlabs"
                  type="password"
                  placeholder="Your ElevenLabs API key"
                  className="mt-1.5"
                />
              </CardContent>
            </Card>

            <Card className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Key className="h-4 w-4 text-indigo-400" /> Exa
                </CardTitle>
                <CardDescription>Company research for contextual interview questions</CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="exa">API Key</Label>
                <Input
                  id="exa"
                  type="password"
                  placeholder="Your Exa API key"
                  className="mt-1.5"
                />
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        <TabsContent value="interview">
          <Card className="border-white/10 bg-white/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4 text-indigo-400" /> Defaults
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="default-lang">Default Language</Label>
                <select
                  id="default-lang"
                  className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  defaultValue="python"
                >
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="java">Java</option>
                  <option value="go">Go</option>
                </select>
              </div>
              <div>
                <Label htmlFor="default-diff">Default Difficulty</Label>
                <select
                  id="default-diff"
                  className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  defaultValue="medium"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <Label htmlFor="session-time">Session Time Limit (minutes)</Label>
                <Input id="session-time" type="number" defaultValue={45} className="mt-1.5" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="voice">
          <Card className="border-white/10 bg-white/5">
            <CardHeader>
              <CardTitle className="text-base">Voice Settings</CardTitle>
              <CardDescription>Configure the AI interviewer voice</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="voice-id">ElevenLabs Voice ID</Label>
                <Input
                  id="voice-id"
                  defaultValue="21m00Tcm4TlvDq8ikWAM"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="stability">Stability (0-1)</Label>
                <Input id="stability" type="number" step="0.1" defaultValue={0.5} className="mt-1.5" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="mt-6">
        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" />
          {saved ? "Saved!" : "Save Settings"}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          API keys are configured server-side via environment variables. See .env.example.
        </p>
      </div>
    </div>
  );
}
