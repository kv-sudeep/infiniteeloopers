import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { useSceneSettings, setSceneSettings } from "@/lib/scene-settings";

export function SceneSettingsPanel() {
  const { enabled, intensity, speed } = useSceneSettings();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="3D background settings"
          title="3D background settings"
        >
          <Sparkles className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-5">
        <div>
          <h3 className="font-serif text-base">3D background</h3>
          <p className="text-xs text-muted-foreground">
            Tune the ambience to your taste.
          </p>
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="scene-enabled" className="text-sm">
            Enabled
          </Label>
          <Switch
            id="scene-enabled"
            checked={enabled}
            onCheckedChange={(v) => setSceneSettings({ enabled: v })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-sm">Intensity</Label>
            <span className="text-xs text-muted-foreground">
              {Math.round(intensity * 100)}%
            </span>
          </div>
          <Slider
            value={[intensity]}
            min={0}
            max={1}
            step={0.05}
            disabled={!enabled}
            onValueChange={([v]) => setSceneSettings({ intensity: v })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-sm">Animation speed</Label>
            <span className="text-xs text-muted-foreground">
              {speed.toFixed(2)}×
            </span>
          </div>
          <Slider
            value={[speed]}
            min={0}
            max={2}
            step={0.05}
            disabled={!enabled}
            onValueChange={([v]) => setSceneSettings({ speed: v })}
          />
        </div>

        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() =>
            setSceneSettings({ enabled: true, intensity: 0.7, speed: 1 })
          }
        >
          Reset to defaults
        </Button>
      </PopoverContent>
    </Popover>
  );
}