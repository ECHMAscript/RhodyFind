# RhodyFind C++ spatial search.
#   make test   - correctness tests (k-d tree vs brute force)
#   make bench  - native benchmark -> ../benchmarks/results.csv and ../src/data/benchmarkNative.json
#   make test-llrb - red-black tree tests (vs std::map), plus the same under AddressSanitizer
#   make wasm   - WebAssembly builds for the web app -> ../src/wasm/kdtree.js and ../src/wasm/board.js
#                 (needs Emscripten's emcc: source ~/emsdk/emsdk_env.sh)

CXX ?= c++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra
BUILD := build

BOARD_EXPORTS := _malloc,_free,_board_create,_board_free,_board_insert,_board_erase,_board_range,_board_next,_board_size,_board_height,_board_check
WASM_EXPORTS := _malloc,_free,_kd_create,_kd_free,_kd_size,_kd_knn,_bf_knn,_kd_bench,_bf_bench,_kd_last_build_ms,_kd_time_query,_bf_time_query,_kd_time_build

.PHONY: test test-llrb bench wasm clean

test: $(BUILD)/tests
	./$(BUILD)/tests

bench: $(BUILD)/bench
	./$(BUILD)/bench ../benchmarks/results.csv ../src/data/benchmarkNative.json

test-llrb: $(BUILD)/llrb_tests $(BUILD)/llrb_tests_asan
	./$(BUILD)/llrb_tests
	./$(BUILD)/llrb_tests_asan > /dev/null && echo "llrb: clean under AddressSanitizer and UBSan"

$(BUILD)/llrb_tests: llrb_tests.cpp llrb.hpp board.hpp | $(BUILD)
	$(CXX) $(CXXFLAGS) llrb_tests.cpp -o $@

$(BUILD)/llrb_tests_asan: llrb_tests.cpp llrb.hpp board.hpp | $(BUILD)
	$(CXX) -std=c++17 -O1 -g -fsanitize=address,undefined llrb_tests.cpp -o $@

$(BUILD)/tests: tests.cpp kdtree.hpp | $(BUILD)
	$(CXX) $(CXXFLAGS) tests.cpp -o $@

$(BUILD)/bench: bench.cpp kdtree.hpp | $(BUILD)
	$(CXX) $(CXXFLAGS) bench.cpp -o $@

$(BUILD):
	mkdir -p $(BUILD)

# One self-contained JS file (the .wasm is embedded), loadable by Metro on the web.
wasm: ../src/wasm/kdtree.js ../src/wasm/board.js

../src/wasm/board.js: board_api.cpp board.hpp llrb.hpp
	mkdir -p ../src/wasm
	emcc -std=c++17 -O3 board_api.cpp -o $@ \
	  -sMODULARIZE=1 -sEXPORT_NAME=createBoardModule -sSINGLE_FILE=1 \
	  -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 \
	  -sEXPORTED_FUNCTIONS=$(BOARD_EXPORTS) -sEXPORTED_RUNTIME_METHODS=HEAPF64,HEAP32

../src/wasm/kdtree.js: wasm_api.cpp kdtree.hpp
	mkdir -p ../src/wasm
	emcc -std=c++17 -O3 wasm_api.cpp -o ../src/wasm/kdtree.js \
	  -sMODULARIZE=1 -sEXPORT_NAME=createKDTreeModule -sSINGLE_FILE=1 \
	  -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 \
	  -sEXPORTED_FUNCTIONS=$(WASM_EXPORTS) -sEXPORTED_RUNTIME_METHODS=HEAPF64,HEAP32

clean:
	rm -rf $(BUILD)
