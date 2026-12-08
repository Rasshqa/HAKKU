import React from "react";
import { Check } from "lucide-react";

export interface StepItem {
  number: number;
  label: string;
}

interface StepProgressProps {
  currentStep: number;
  totalSteps: number;
  steps: StepItem[];
}

export function StepProgress({ currentStep, steps }: StepProgressProps) {
  return (
    <div className="w-full bg-white border-b border-slate-200 py-3.5 px-4 sm:px-6 print:hidden">
      <div className="max-w-5xl mx-auto">
        {/* Mobile & Tablet View */}
        <div className="lg:hidden space-y-2">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-900">
            <span className="text-[#1B365D]">TAHAP 0{currentStep} / 0{steps.length}</span>
            <span className="text-slate-900">{steps[currentStep - 1]?.label}</span>
          </div>
          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#1B365D] h-full transition-all duration-300"
              style={{ width: `${(currentStep / steps.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Desktop View */}
        <div className="hidden lg:flex flex-wrap items-center justify-between gap-y-2">
          {steps.map((step, idx) => {
            const isCompleted = currentStep > step.number;
            const isCurrent = currentStep === step.number;

            return (
              <React.Fragment key={step.number}>
                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold transition-all border ${
                      isCompleted
                        ? "bg-[#1B365D] text-white border-[#1B365D]"
                        : isCurrent
                        ? "bg-[#1B365D] text-white border-[#1B365D] ring-2 ring-[#1B365D]/20"
                        : "bg-slate-50 text-slate-600 border-slate-300"
                    }`}
                  >
                    {isCompleted ? <Check className="w-4 h-4 stroke-[2.5]" /> : `0${step.number}`}
                  </div>
                  <span
                    className={`text-xs whitespace-nowrap transition-colors ${
                      isCurrent
                        ? "text-[#1B365D] font-bold"
                        : isCompleted
                        ? "text-slate-900 font-semibold"
                        : "text-slate-600 font-medium"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>

                {idx < steps.length - 1 && (
                  <div
                    className={`flex-1 min-w-[16px] h-0.5 mx-2 transition-colors ${
                      currentStep > step.number ? "bg-[#1B365D]" : "bg-slate-200"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
